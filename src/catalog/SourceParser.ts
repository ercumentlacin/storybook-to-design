import { Project, SyntaxKind, type SourceFile, type Symbol as MorphSymbol } from 'ts-morph';
import { ComponentEntrySchema, CatalogRegistrySchema } from './schema';
import type { ComponentEntry, CatalogRegistry } from '../types/catalog';

function isUppercaseFirst(name: string): boolean {
  return name.length > 0 && name[0] === name[0].toUpperCase() && /[A-Z]/.test(name[0]);
}

function extractPropsFromSymbols(
  symbols: MorphSymbol[],
  typeSource: SourceFile,
): ComponentEntry['props'] {
  return symbols
    .filter((sym) => {
      const name = sym.getName();
      // Skip internal TS symbols
      return !name.startsWith('__') && !name.startsWith('[');
    })
    .map((sym) => {
      const type = sym.getTypeAtLocation(typeSource);
      return {
        name: sym.getName(),
        type: type.getText(),
        required: !sym.isOptional(),
      };
    });
}

function extractPropsFromFirstParam(
  sourceFile: SourceFile,
  paramTypeName: string | undefined,
): ComponentEntry['props'] {
  if (!paramTypeName) return [];

  // Find the interface or type alias in the source file
  const iface = sourceFile.getInterface(paramTypeName);
  if (iface) {
    return iface.getProperties().map((prop) => ({
      name: prop.getName(),
      type: prop.getType().getText(),
      required: !prop.hasQuestionToken(),
    }));
  }

  const typeAlias = sourceFile.getTypeAlias(paramTypeName);
  if (typeAlias) {
    const symbols = typeAlias.getType().getProperties();
    return extractPropsFromSymbols(symbols, sourceFile);
  }

  return [];
}

function getParamTypeName(param: import('ts-morph').ParameterDeclaration): string | undefined {
  const typeNode = param.getTypeNode();
  if (!typeNode) return undefined;
  return typeNode.getText();
}

function extractComponentsFromFile(
  sourceFile: SourceFile,
  components: Record<string, ComponentEntry>,
): void {
  const filePath = sourceFile.getFilePath();

  // Pattern a: named export function Button(...)
  for (const fn of sourceFile.getFunctions()) {
    if (!fn.hasExportKeyword()) continue;
    const name = fn.getName();
    if (!name || !isUppercaseFirst(name)) continue;

    const params = fn.getParameters();
    if (params.length === 0) continue;

    const typeName = getParamTypeName(params[0]);
    const props = extractPropsFromFirstParam(sourceFile, typeName);

    const entry = ComponentEntrySchema.parse({
      name,
      filePath,
      props,
      usageExamples: [],
      tags: [],
    });
    components[name] = entry;
  }

  // Pattern b, c, d: export const ... = arrow | forwardRef | memo
  for (const stmt of sourceFile.getVariableStatements()) {
    if (!stmt.hasExportKeyword()) continue;

    for (const decl of stmt.getDeclarations()) {
      const name = decl.getName();
      if (!isUppercaseFirst(name)) continue;

      const initializer = decl.getInitializer();
      if (!initializer) continue;

      const kind = initializer.getKind();

      // Pattern b: arrow function
      if (kind === SyntaxKind.ArrowFunction) {
        const arrowFn = initializer.asKindOrThrow(SyntaxKind.ArrowFunction);
        const params = arrowFn.getParameters();
        if (params.length === 0) continue;

        const typeName = getParamTypeName(params[0]);
        const props = extractPropsFromFirstParam(sourceFile, typeName);

        const entry = ComponentEntrySchema.parse({
          name,
          filePath,
          props,
          usageExamples: [],
          tags: [],
        });
        components[name] = entry;
        continue;
      }

      // Pattern c & d: call expression (forwardRef or memo)
      if (kind === SyntaxKind.CallExpression) {
        const callExpr = initializer.asKindOrThrow(SyntaxKind.CallExpression);
        const exprText = callExpr.getExpression().getText();

        const isForwardRef = exprText === 'React.forwardRef' || exprText === 'forwardRef';
        const isMemo = exprText === 'React.memo' || exprText === 'memo';

        if (!isForwardRef && !isMemo) continue;

        let props: ComponentEntry['props'] = [];

        if (isForwardRef) {
          // forwardRef first arg is render function: (props, ref) => ...
          // Type args: React.forwardRef<RefType, PropsType>
          const typeArgs = callExpr.getTypeArguments();
          if (typeArgs.length >= 2) {
            const propsTypeName = typeArgs[1].getText();
            props = extractPropsFromFirstParam(sourceFile, propsTypeName);
          } else {
            // Try to extract from first argument's parameters
            const args = callExpr.getArguments();
            if (args.length > 0) {
              const firstArg = args[0];
              if (
                firstArg.getKind() === SyntaxKind.ArrowFunction ||
                firstArg.getKind() === SyntaxKind.FunctionExpression
              ) {
                const fn =
                  firstArg.getKind() === SyntaxKind.ArrowFunction
                    ? firstArg.asKindOrThrow(SyntaxKind.ArrowFunction)
                    : firstArg.asKindOrThrow(SyntaxKind.FunctionExpression);
                const params = fn.getParameters();
                if (params.length > 0) {
                  const typeName = getParamTypeName(params[0]);
                  props = extractPropsFromFirstParam(sourceFile, typeName);
                }
              }
            }
          }
        } else {
          // memo: first arg is the wrapped component (function or identifier)
          // For memo(SomeComponent), we need to look up SomeComponent's props
          // For memo((props: PropsType) => ...), extract from inline function
          const args = callExpr.getArguments();
          if (args.length > 0) {
            const firstArg = args[0];
            const argKind = firstArg.getKind();

            if (argKind === SyntaxKind.ArrowFunction || argKind === SyntaxKind.FunctionExpression) {
              const fn =
                argKind === SyntaxKind.ArrowFunction
                  ? firstArg.asKindOrThrow(SyntaxKind.ArrowFunction)
                  : firstArg.asKindOrThrow(SyntaxKind.FunctionExpression);
              const params = fn.getParameters();
              if (params.length > 0) {
                const typeName = getParamTypeName(params[0]);
                props = extractPropsFromFirstParam(sourceFile, typeName);
              }
            } else if (argKind === SyntaxKind.Identifier) {
              // memo(NamedFunction) — find the named function and extract its props
              const identifier = firstArg.asKindOrThrow(SyntaxKind.Identifier);
              const innerName = identifier.getText();
              const innerFn = sourceFile.getFunction(innerName);
              if (innerFn) {
                const params = innerFn.getParameters();
                if (params.length > 0) {
                  const typeName = getParamTypeName(params[0]);
                  props = extractPropsFromFirstParam(sourceFile, typeName);
                }
              }
            }
          }
        }

        const entry = ComponentEntrySchema.parse({
          name,
          filePath,
          props,
          usageExamples: [],
          tags: [],
        });
        components[name] = entry;
      }
    }
  }
}

export class SourceParser {
  buildFromSource(globPatterns: string[]): CatalogRegistry {
    const project = new Project({
      skipAddingFilesFromTsConfig: true,
      skipFileDependencyResolution: true,
    });

    project.addSourceFilesAtPaths(globPatterns);

    const components: Record<string, ComponentEntry> = {};

    for (const sourceFile of project.getSourceFiles()) {
      extractComponentsFromFile(sourceFile, components);
    }

    return CatalogRegistrySchema.parse({
      version: '1',
      builtAt: new Date().toISOString(),
      components,
    });
  }
}

export function lookupComponent(
  registry: CatalogRegistry,
  name: string,
): ComponentEntry | undefined {
  return registry.components[name];
}

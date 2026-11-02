import ts from "typescript";
const factories = new Set([
  "getT",
  "useT",
  "getTranslations",
  "useTranslations",
]);
export function checkTranslations(
  source: string,
  filename: string,
  keys: Readonly<Record<string, string>>,
): string[] {
  const errors: string[] = [];
  const ast = ts.createSourceFile(
    filename,
    source,
    ts.ScriptTarget.Latest,
    true,
    filename.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  function walk(node: ts.Node, bindings: Map<string, string>) {
    const scope =
      ts.isBlock(node) || ts.isSourceFile(node) ? new Map(bindings) : bindings;
    if (
      ts.isVariableDeclaration(node) &&
      ts.isIdentifier(node.name) &&
      node.initializer
    ) {
      const init = ts.isAwaitExpression(node.initializer)
        ? node.initializer.expression
        : node.initializer;
      if (
        ts.isCallExpression(init) &&
        ts.isIdentifier(init.expression) &&
        factories.has(init.expression.text)
      ) {
        const arg = init.arguments[0];
        let namespace: string | undefined;
        if (!arg) namespace = "";
        else if (ts.isStringLiteralLike(arg)) namespace = arg.text;
        else if (ts.isObjectLiteralExpression(arg)) {
          const field = arg.properties.find(
            (p) =>
              ts.isPropertyAssignment(p) && p.name.getText(ast) === "namespace",
          );
          if (!field) namespace = "";
          else if (
            field &&
            ts.isPropertyAssignment(field) &&
            ts.isStringLiteralLike(field.initializer)
          )
            namespace = field.initializer.text;
        }
        if (namespace === undefined)
          errors.push(
            `${filename}: translation namespace must be statically known`,
          );
        else scope.set(node.name.text, namespace);
      } else scope.delete(node.name.text);
    }
    if (ts.isCallExpression(node)) {
      const callee = node.expression;
      const name = ts.isIdentifier(callee)
        ? callee.text
        : ts.isPropertyAccessExpression(callee) &&
            ts.isIdentifier(callee.expression) &&
            ["rich", "markup", "raw"].includes(callee.name.text)
          ? callee.expression.text
          : undefined;
      const namespace = name === undefined ? undefined : scope.get(name);
      const key = node.arguments[0];
      if (namespace !== undefined && key && ts.isStringLiteralLike(key)) {
        const full = namespace ? `${namespace}.${key.text}` : key.text;
        const rawObject =
          ts.isPropertyAccessExpression(callee) &&
          callee.name.text === "raw" &&
          Object.keys(keys).some((path) => path.startsWith(full + "."));
        if (!(full in keys) && !rawObject)
          errors.push(`${filename}: unknown copy key ${full}`);
      }
    }
    ts.forEachChild(node, (child) => walk(child, scope));
  }
  walk(ast, new Map());
  return errors;
}

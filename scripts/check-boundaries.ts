import ts from "typescript";
import { readFile, readdir } from "node:fs/promises";
// Inspect directives and import ASTs; also forbid secrets in universal web helpers.
for (const folder of ["apps/web/src", "packages/shared/src"]) {
  for (const file of await readdir(folder, {
    recursive: true,
    withFileTypes: true,
  })) {
    if (!file.isFile() || !/\.(tsx?|mjs)$/.test(file.name)) continue;
    const path = `${file.parentPath}/${file.name}`,
      source = await readFile(path, "utf8");
    const ast = ts.createSourceFile(path, source, ts.ScriptTarget.Latest, true);
    const client = ast.statements.some(
      (s) =>
        ts.isExpressionStatement(s) &&
        ts.isStringLiteral(s.expression) &&
        s.expression.text === "use client",
    );
    function visit(node: ts.Node) {
      // Erased type imports cannot cross the runtime boundary or expose secrets.
      if (ts.isImportDeclaration(node) && node.importClause?.isTypeOnly) return;
      if (ts.isExportDeclaration(node) && node.isTypeOnly) return;
      let specifier: string | undefined;
      if (
        (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) &&
        node.moduleSpecifier &&
        ts.isStringLiteral(node.moduleSpecifier)
      )
        specifier = node.moduleSpecifier.text;
      if (
        ts.isCallExpression(node) &&
        node.expression.kind === ts.SyntaxKind.ImportKeyword &&
        node.arguments[0] &&
        ts.isStringLiteral(node.arguments[0])
      )
        specifier = node.arguments[0].text;
      if (
        specifier &&
        (client || folder.startsWith("packages/shared")) &&
        /@gigwura\/(server|db)|(?:^|\/)server(?:\/|$)|(?:^|\/)admin(?:\.|\/|$)|drizzle-orm|^postgres$/.test(
          specifier,
        )
      )
        throw new Error(
          `Server import in client/isomorphic file ${path}: ${specifier}`,
        );
      ts.forEachChild(node, visit);
    }
    visit(ast);
  }
}

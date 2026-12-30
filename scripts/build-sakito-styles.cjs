const fs = require("node:fs");
const path = require("node:path");
const postcss = require("postcss");

const target = process.argv[2];
if (!target) throw new Error("Specify the SAKITO public/gacha directory");

const scope = "#gacha-root";
for (const name of ["base.css", "coin.css", "results.css", "storybook.css"]) {
  const storybook = name === "storybook.css";
  const source = path.resolve(__dirname, "../src/app/styles", storybook ? "sakito-storybook.css" : name);
  const css = postcss.parse(fs.readFileSync(source, "utf8"), { from: source });
  css.walkRules(rule => {
    if (rule.parent.type === "atrule" && rule.parent.name.endsWith("keyframes")) return;

    rule.selectors = rule.selectors.map(selector => {
      if (selector === "html" || selector === ":root" || selector === "body") return scope;
      if (selector.startsWith(scope)) return selector;
      if (storybook && selector.startsWith("[data-gacha-count")) return scope + selector;
      if (selector.startsWith("body:has(")) return selector.replace(/^body/, scope);
      if (selector.startsWith("body.")) return `${selector} ${scope}`;
      if (selector.startsWith("body[")) return selector.replace(/^(body\[[^\]]+\])\s+/, `$1 ${scope} `);
      return `${scope} ${selector}`;
    });
  });
  fs.writeFileSync(path.join(target, name), css.toString());
}

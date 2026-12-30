const fs = require("node:fs");
const path = require("node:path");


const root = path.resolve(__dirname, "..");
const target = path.resolve(process.argv[2]);
const work = path.resolve(process.argv[3]);
const entry = "rails-prototype/gacha-entry.tsx";
const modules = new Set();
const dependencies = new Map([
  ["react", "react"],
  ["react/jsx-runtime", "jsx-runtime"],
  ["react-dom/client", "react-dom-client"],
  ["@react-three/fiber", "fiber"],
  ["three", "three"],
  ["matter-js", "matter"],
]);
const relative = (from, to) => "./" + path.relative(path.dirname(from), to).split(path.sep).join("/");
const output = name => name === entry ? "gacha.js" : name.replace(/^src[\\/]/, "").replace(/\.tsx?$/, ".js");

function compile(name) {
  if (modules.has(name)) return;
  modules.add(name);
  const outputText = fs.readFileSync(path.join(work, "compiled", name.replace(/\.tsx?$/, ".js")), "utf8");
  const js = outputText.replace(/(\bfrom\s+["'])([^"']+)(["'])/g, (_, start, specifier, end) => {
    const dependency = dependencies.get(specifier);
    if (dependency) return start + relative(output(name), "vendor/" + dependency + ".js") + end;
    const base = specifier.startsWith("@/") ? path.join("src", specifier.slice(2))
      : specifier.startsWith(".") ? path.join(path.dirname(name), specifier) : null;
    const file = base && [".ts", ".tsx"].map(ext => base + ext).find(candidate => fs.existsSync(path.join(root, candidate)));
    if (!file) throw new Error("Unresolved import: " + specifier + " in " + name);
    compile(file);
    return start + relative(output(name), output(file)) + end;
  });
  write(output(name), js);
}

function write(name, contents, directory = target) {
  const file = path.join(directory, name);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, contents);
}

compile(entry);
for (const [specifier, name] of dependencies) {
  const exports = { react: "Component, useEffect, useMemo, useRef, useState", "jsx-runtime": "jsx, jsxs, Fragment", "react-dom-client": "createRoot", fiber: "Canvas, useFrame" }[name];
  write("vendor-input/" + name + ".js",
    (exports ? "export { " + exports + " } from " : "export * from ") + JSON.stringify(specifier) + ";\n" +
    (specifier === "matter-js" ? 'export { default } from "matter-js";\n' : ""), work);
}




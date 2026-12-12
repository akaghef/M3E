/// <reference types="vite/client" />
/// <reference lib="esnext.disposable" />
import { newQuickJSWASMModuleFromVariant, newVariant, type QuickJSHandle } from "quickjs-emscripten-core";
import variant from "@jitl/quickjs-wasmfile-release-sync";
import wasm from "@jitl/quickjs-wasmfile-release-sync/wasm?url";

export type RuleKind = "filter" | "palette";
let engine: ReturnType<typeof newQuickJSWASMModuleFromVariant> | undefined;

/** Run locally authored JS without exposing the page, network, storage or host functions. */
export async function compileRule(source: string) {
  if (!source.trim() || source.length > 65536) throw Error("スクリプトは 1〜65,536 文字で指定してください。");
  engine ??= newQuickJSWASMModuleFromVariant(newVariant(variant, { wasmLocation: wasm })).catch(error => {
    engine = undefined;
    throw error;
  });
  const vm = (await engine).newContext();
  let deadline = performance.now() + 100;
  vm.runtime.setMemoryLimit(8 * 1024 * 1024);
  vm.runtime.setMaxStackSize(256 * 1024);
  vm.runtime.setInterruptHandler(() => performance.now() > deadline);
  const handles: QuickJSHandle[] = [];
  const keep = (handle: QuickJSHandle) => { handles.push(handle); return handle; };
  const dispose = () => { for (const handle of handles.reverse()) handle.dispose(); vm.dispose(); };
  try {
    const module = keep(vm.unwrapResult(vm.evalCode(source, "rule.mjs", { type: "module" })));
    const rule = keep(vm.getProp(module, "default"));
    if (vm.typeof(rule) !== "object" || vm.eq(rule, vm.null)) throw Error("export default に表示規則を指定してください。");
    const nameField = keep(vm.getProp(rule, "name"));
    const name = vm.typeof(nameField) === "string" ? vm.getString(nameField).trim() : "";
    const kind = vm.getString(keep(vm.getProp(rule, "kind")));
    const node = keep(vm.getProp(rule, "node"));
    const edge = keep(vm.getProp(rule, "edge"));
    if (!name || name.length > 80 || (kind !== "filter" && kind !== "palette") || vm.typeof(node) !== "function")
      throw Error("name、kind（filter / palette）、node 関数を export default に指定してください。");
    if (vm.typeof(edge) !== "undefined" && (kind !== "filter" || vm.typeof(edge) !== "function"))
      throw Error("edge はフィルタの関数として指定してください。");
    const call = keep(vm.unwrapResult(vm.evalCode("(fn, json) => fn(JSON.parse(json))")));
    return {
      name, kind: kind as RuleKind, dispose,
      evaluate(part: "node" | "edge", json: string): boolean | string | null {
        const fn = part === "node" ? node : edge;
        if (vm.typeof(fn) === "undefined") return true;
        deadline = performance.now() + 25;
        return vm.newString(json).consume(arg => vm.unwrapResult(vm.callFunction(call, vm.undefined, fn, arg)).consume(value => {
          if (kind === "filter" && vm.typeof(value) === "boolean") return vm.eq(value, vm.true);
          if (kind === "palette") {
            if (vm.eq(value, vm.null)) return null;
            if (vm.typeof(value) === "string") {
              const color = vm.getString(value);
              if (/^#[0-9a-f]{6}$/i.test(color)) return color;
            }
          }
          throw Error(kind === "filter" ? "フィルタは true / false を返してください。" : "パレットは #RRGGBB または null を返してください。");
        }));
      },
    };
  } catch (error) { dispose(); throw error; }
}
export type CompiledRule = Awaited<ReturnType<typeof compileRule>>;

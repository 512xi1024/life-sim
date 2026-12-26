/**
 * WebGL 可用性检测。
 *
 * 单独放一个文件、不 import three：首页要静态引用它来决定「3D 房间」开关能不能点，
 * 又不能让 three 进主包。
 */
export function hasWebGL(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

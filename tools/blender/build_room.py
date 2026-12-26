"""
用 Blender 无界面模式生成 3D 房间并导出 GLB。

运行：
    blender.exe -b --factory-startup --python tools/blender/build_room.py -- public/models/room.glb

约定（网页端按名字找物体）：
    furniture_<id>   可点击的家具组（点击后由网页决定跳转/弹窗）
    slot_<slotId>    展示位锚点（空物体，位置即摆放点；id 与数据库 roomItems.slotId 一致）
    walk_bounds      房间可行走范围（自定义属性 min/max）
    collider_<name>  不可穿过的家具占位（自定义属性 min/max）

单位：米。Blender 是 Z 轴向上，导出 glTF 时自动转成 Y 轴向上。
"""

import sys

import bpy

out_path = "public/models/room.glb"
if "--" in sys.argv:
    args = sys.argv[sys.argv.index("--") + 1 :]
    if args:
        out_path = args[0]

bpy.ops.wm.read_factory_settings(use_empty=True)


def make_material(name, color, roughness=0.85, emission=None):
    material = bpy.data.materials.new(name)
    material.use_nodes = True
    bsdf = material.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*color, 1)
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        for key in ("Emission Color", "Emission"):
            if key in bsdf.inputs:
                bsdf.inputs[key].default_value = (*emission, 1)
                break
        if "Emission Strength" in bsdf.inputs:
            bsdf.inputs["Emission Strength"].default_value = 1.0
    return material


def box(name, size, location, material, parent=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=location)
    obj = bpy.context.active_object
    obj.name = name
    obj.scale = size
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    obj.data.materials.append(material)
    if parent is not None:
        obj.parent = parent
    return obj


def empty(name, location, parent=None):
    bpy.ops.object.empty_add(type="PLAIN_AXES", location=location)
    obj = bpy.context.active_object
    obj.name = name
    if parent is not None:
        obj.parent = parent
    return obj


def collider(name, size, location):
    x, y = location
    obj = empty("collider_" + name, (x, y, 0))
    obj["min"] = [x - size[0] / 2, y - size[1] / 2]
    obj["max"] = [x + size[0] / 2, y + size[1] / 2]
    return obj


M = {
    "floor": make_material("floor", (0.62, 0.42, 0.28)),
    "wall": make_material("wall", (0.86, 0.76, 0.62)),
    "wood": make_material("wood", (0.36, 0.23, 0.15)),
    "wood_dark": make_material("wood_dark", (0.24, 0.15, 0.10)),
    "stone": make_material("stone", (0.45, 0.40, 0.36)),
    "fire": make_material("fire", (1.0, 0.55, 0.18), emission=(1.0, 0.45, 0.12)),
    "window": make_material("window", (0.62, 0.74, 0.78), emission=(0.55, 0.68, 0.74)),
    "book_a": make_material("book_a", (0.42, 0.50, 0.39)),
    "book_b": make_material("book_b", (0.72, 0.45, 0.34)),
    "book_c": make_material("book_c", (0.35, 0.42, 0.55)),
}

ROOM_W, ROOM_D, ROOM_H = 9.0, 7.0, 3.2

# ---- 房间外壳 ----
box("room_floor", (ROOM_W, ROOM_D, 0.1), (0, 0, -0.05), M["floor"])
box("room_wall_back", (ROOM_W, 0.12, ROOM_H), (0, ROOM_D / 2, ROOM_H / 2), M["wall"])
box("room_wall_left", (0.12, ROOM_D, ROOM_H), (-ROOM_W / 2, 0, ROOM_H / 2), M["wall"])
box("room_wall_right", (0.12, ROOM_D, ROOM_H), (ROOM_W / 2, 0, ROOM_H / 2), M["wall"])
box("room_window", (1.4, 0.06, 1.2), (2.4, ROOM_D / 2 - 0.08, 2.0), M["window"])

# ---- 书桌（日常） ----
desk = empty("furniture_desk", (-1.8, 1.9, 0))
box("desk_top", (2.0, 1.0, 0.1), (0, 0, 0.78), M["wood"], desk)
for i, (x, y) in enumerate([(-0.9, -0.4), (0.9, -0.4), (-0.9, 0.4), (0.9, 0.4)]):
    box(f"desk_leg_{i}", (0.1, 0.1, 0.78), (x, y, 0.39), M["wood_dark"], desk)
collider("desk", (2.2, 1.2), (-1.8, 1.9))

# ---- 书架（长期项目） ----
shelf = empty("furniture_bookshelf", (1.2, 3.05, 0))
box("shelf_frame", (1.7, 0.45, 2.4), (0, 0, 1.2), M["wood_dark"], shelf)
for i, z in enumerate((0.5, 1.1, 1.7)):
    box(f"shelf_board_{i}", (1.5, 0.05, 0.06), (0, -0.24, z), M["wood"], shelf)
for i, (x, z, m) in enumerate([(-0.5, 1.2, "book_a"), (-0.3, 1.2, "book_b"), (-0.1, 1.2, "book_c"), (0.3, 1.8, "book_b"), (0.5, 1.8, "book_a")]):
    box(f"shelf_book_{i}", (0.14, 0.3, 0.26), (x, -0.1, z), M[m], shelf)
collider("bookshelf", (1.9, 0.7), (1.2, 3.05))

# ---- 壁炉（装饰 + 收藏展示） ----
fire = empty("furniture_fireplace", (3.2, 3.1, 0))
box("fire_body", (1.6, 0.7, 1.5), (0, 0, 0.75), M["stone"], fire)
box("fire_glow", (0.8, 0.1, 0.7), (0, -0.36, 0.45), M["fire"], fire)
collider("fireplace", (1.8, 0.9), (3.2, 3.1))

# ---- 门（好友） ----
door = empty("furniture_door", (-4.4, -1.0, 0))
box("door_panel", (0.1, 1.2, 2.2), (0, 0, 1.1), M["wood"], door)
collider("door", (0.3, 1.4), (-4.4, -1.0))

# ---- 展示位锚点（id 与 roomItems.slotId 一致） ----
empty("slot_desk_1", (-1.8, 1.9, 0.86))
empty("slot_wall_1", (-2.9, 3.42, 1.9))
empty("slot_shelf_1", (1.2, 2.95, 2.46))
empty("slot_shelf_2", (1.2, 2.78, 1.76))
empty("slot_window_1", (2.4, 3.35, 1.42))
empty("slot_floor_1", (-0.6, -1.2, 0.02))
empty("slot_floor_2", (2.6, -1.0, 0.02))

# ---- 可行走范围 ----
bounds = empty("walk_bounds", (0, 0, 0))
bounds["min"] = [-ROOM_W / 2 + 0.5, -ROOM_D / 2 + 0.5]
bounds["max"] = [ROOM_W / 2 - 0.5, ROOM_D / 2 - 0.5]

bpy.ops.export_scene.gltf(
    filepath=out_path,
    export_format="GLB",
    export_apply=True,
    export_yup=True,
    export_extras=True,
)
print("EXPORTED", out_path)

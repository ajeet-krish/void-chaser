#!/usr/bin/env python3
"""Normalize five source models into unit bounding-radius GLBs for the game.

Invoked by tools/export_glb.sh:

    blender --background --factory-startup --python tools/export_glb.py

For every spec the source is imported, every mesh object has its transforms
applied, all meshes are joined into one, the origin is recentered to the
geometry center, and each model is scaled uniformly so its bounding-box
half diagonal equals 1.0; the runtime loader re-normalizes defensively with
the vertex bounding sphere. Materials are left untouched; the game tints per
instance.
"""

import os
import sys

import bpy
from mathutils import Vector

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(ROOT, "public", "models")

UKS = os.path.join("assets", "Ultimate Space Kit - March 2023")

SPECS = [
    (
        "coin-crystal.glb",
        [
            os.path.join("assets", "Crystal Pack-glb", "Crystal-Ftu5CcnxFZ.glb"),
        ],
    ),
    (
        "asteroid-rock.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Rock_2.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Rock_2.blend"),
        ],
    ),
    (
        "satellite-dish.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Roof_Radar.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Roof_Radar.blend"),
        ],
    ),
    (
        "debris-panel.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "SolarPanel_Structure.gltf"),
            os.path.join(UKS, "Environment", "Blends", "SolarPanel_Structure.blend"),
        ],
    ),
    (
        "planet-1.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_1.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_1.blend"),
        ],
    ),
    (
        "planet-2.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_2.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_2.blend"),
        ],
    ),
    (
        "planet-3.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_3.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_3.blend"),
        ],
    ),
    (
        "planet-4.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_4.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_4.blend"),
        ],
    ),
    (
        "planet-5.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_5.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_5.blend"),
        ],
    ),
    (
        "planet-6.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_6.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_6.blend"),
        ],
    ),
    (
        "ship-frog.glb",
        [
            os.path.join(UKS, "Vehicles", "GLTF", "Spaceship_FinnTheFrog.gltf"),
            os.path.join(UKS, "Vehicles", "Blends", "Spaceship_FinnTheFrog.blend"),
        ],
    ),
    (
        "ship-redpanda.glb",
        [
            os.path.join(UKS, "Vehicles", "GLTF", "Spaceship_RaeTheRedPanda.gltf"),
            os.path.join(UKS, "Vehicles", "Blends", "Spaceship_RaeTheRedPanda.blend"),
        ],
    ),
    (
        "ship-flamingo.glb",
        [
            os.path.join(UKS, "Vehicles", "GLTF", "Spaceship_FernandoTheFlamingo.gltf"),
            os.path.join(UKS, "Vehicles", "Blends", "Spaceship_FernandoTheFlamingo.blend"),
        ],
    ),
    (
        "ship-bee.glb",
        [
            os.path.join(UKS, "Vehicles", "GLTF", "Spaceship_BarbaraTheBee.gltf"),
            os.path.join(UKS, "Vehicles", "Blends", "Spaceship_BarbaraTheBee.blend"),
        ],
    ),
    (
        "ship-liz.glb",
        [
            os.path.join(UKS, "Vehicles", "OBJ", "Spaceship by Liz Reddington.glb"),
        ],
    ),
    (
        "ship-liz-2.glb",
        [
            os.path.join(UKS, "Vehicles", "OBJ", "Spaceship by Liz Reddington - 647DTebhyBD.glb"),
        ],
    ),
    (
        "ship-xwing.glb",
        [
            os.path.join(UKS, "Vehicles", "OBJ", "T-65 X-Wing Starfighter by Ti Kawamoto - 100p3RNw-5Q.glb"),
        ],
    ),
    (
        "astronaut-frog.glb",
        [
            os.path.join(UKS, "Characters", "GLTF", "Astronaut_FinnTheFrog.gltf"),
            os.path.join(UKS, "Characters", "Blends", "Astronaut_FinnTheFrog.blend"),
        ],
    ),
    (
        "astronaut-redpanda.glb",
        [
            os.path.join(UKS, "Characters", "Blends", "Astronaut_RaeTheRedPanda.blend"),
            os.path.join(UKS, "Characters", "GLTF", "Astronaut_RaeTheRedPanda.gltf"),
        ],
    ),
    (
        "astronaut-flamingo.glb",
        [
            os.path.join(UKS, "Characters", "GLTF", "Astronaut_FernandoTheFlamingo.gltf"),
            os.path.join(UKS, "Characters", "Blends", "Astronaut_FernandoTheFlamingo.blend"),
        ],
    ),
    (
        "astronaut-bee.glb",
        [
            os.path.join(UKS, "Characters", "GLTF", "Astronaut_BarbaraTheBee.gltf"),
            os.path.join(UKS, "Characters", "Blends", "Astronaut_BarbaraTheBee.blend"),
        ],
    ),
    (
        "planet-7.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_7.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_7.blend"),
        ],
    ),
    (
        "planet-8.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_8.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_8.blend"),
        ],
    ),
    (
        "planet-9.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_9.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_9.blend"),
        ],
    ),
    (
        "planet-10.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_10.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_10.blend"),
        ],
    ),
    (
        "planet-11.glb",
        [
            os.path.join(UKS, "Environment", "GLTF", "Planet_11.gltf"),
            os.path.join(UKS, "Environment", "Blends", "Planet_11.blend"),
        ],
    ),
]

TRI_FLAG_LIMIT = 15000


def log(message):
    print("[export_glb] " + message, flush=True)


def mesh_objects():
    return [obj for obj in bpy.data.objects if obj.type == "MESH"]


def drop_non_mesh_objects():
    for obj in list(bpy.data.objects):
        if obj.type != "MESH":
            bpy.data.objects.remove(obj, do_unlink=True)


def load_source(path):
    if path.lower().endswith(".blend"):
        bpy.ops.wm.open_mainfile(filepath=path)
        if bpy.context.mode != "OBJECT":
            bpy.ops.object.mode_set(mode="OBJECT")
    elif path.lower().endswith((".gltf", ".glb")):
        bpy.ops.import_scene.gltf(filepath=path)
    else:
        log("unsupported source extension: " + path)
        return False
    return bool(mesh_objects())


def select_all_meshes():
    bpy.ops.object.select_all(action="DESELECT")
    for obj in mesh_objects():
        try:
            obj.hide_set(False)
        except RuntimeError:
            pass
        obj.hide_viewport = False
        obj.hide_render = False
        obj.select_set(True)


def bbox_metrics_local(obj):
    bpy.context.view_layer.update()
    corners = [Vector(corner) for corner in obj.bound_box]
    mins = Vector(tuple(min(corner[axis] for corner in corners) for axis in range(3)))
    maxs = Vector(tuple(max(corner[axis] for corner in corners) for axis in range(3)))
    center = (mins + maxs) * 0.5
    radius = max((corner - center).length for corner in corners)
    return center, radius


def bbox_metrics_world(objects):
    corners = []
    for obj in objects:
        matrix = obj.matrix_world
        for corner in obj.bound_box:
            corners.append(matrix @ Vector(corner))
    mins = Vector(tuple(min(corner[axis] for corner in corners) for axis in range(3)))
    maxs = Vector(tuple(max(corner[axis] for corner in corners) for axis in range(3)))
    center = (mins + maxs) * 0.5
    radius = max((corner - center).length for corner in corners)
    return center, radius


def triangle_count(obj):
    return sum(len(poly.vertices) - 2 for poly in obj.data.polygons)


def load_first_usable(candidates):
    errors = []
    for rel in candidates:
        source = os.path.join(ROOT, rel)
        if not os.path.isfile(source):
            errors.append(rel + " (missing)")
            log("candidate missing: " + rel)
            continue
        bpy.ops.wm.read_factory_settings(use_empty=True)
        try:
            if load_source(source):
                return rel, errors
            errors.append(rel + " (no mesh objects)")
            log("candidate produced no mesh: " + rel)
        except Exception as exc:
            errors.append(rel + " (" + str(exc) + ")")
            log("candidate failed: " + rel + " -> " + str(exc))
    return None, errors


def export_model(output_name, candidates):
    source_rel, errors = load_first_usable(candidates)
    if source_rel is None:
        log("FAIL " + output_name + " no loadable source: " + "; ".join(errors))
        return None

    used_fallback = source_rel != candidates[0]
    if used_fallback:
        log("fallback used for " + output_name + ": " + source_rel)

    select_all_meshes()
    drop_non_mesh_objects()
    select_all_meshes()
    meshes = [obj for obj in mesh_objects() if obj.select_get()]
    if not meshes:
        log("FAIL " + output_name + " no selectable mesh objects")
        return None
    active = meshes[0]
    bpy.context.view_layer.objects.active = active
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    if len(meshes) > 1:
        log("joining " + str(len(meshes)) + " meshes for " + output_name)
        bpy.ops.object.join()

    obj = bpy.context.view_layer.objects.active
    bpy.ops.object.origin_set(type="ORIGIN_GEOMETRY", center="BOUNDS")
    _, radius_before = bbox_metrics_local(obj)
    if radius_before <= 0.0:
        log("FAIL " + output_name + " degenerate bounding radius")
        return None
    factor = 1.0 / radius_before
    obj.scale = (factor, factor, factor)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    _, radius_scaled = bbox_metrics_local(obj)

    out_path = os.path.join(OUT_DIR, output_name)
    os.makedirs(OUT_DIR, exist_ok=True)
    bpy.ops.object.select_all(action="DESELECT")
    obj.select_set(True)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
    )

    tris = triangle_count(obj)
    size = os.path.getsize(out_path)
    result = (
        "RESULT file=" + output_name
        + " source=" + ("fallback:" if used_fallback else "primary:") + source_rel
        + " radius_before=" + format(radius_before, ".6f")
        + " radius_export=" + format(radius_scaled, ".6f")
        + " tris=" + str(tris)
        + " size=" + str(size)
        + (" TRI_FLAG=HIGH" if tris > TRI_FLAG_LIMIT else "")
    )
    log(result)
    return {"output": output_name, "tris": tris, "size": size, "result": result}


def verify_output(output_name):
    out_path = os.path.join(OUT_DIR, output_name)
    if not os.path.isfile(out_path):
        log("VERIFY FAIL " + output_name + " missing file")
        return None
    try:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=out_path)
        meshes = mesh_objects()
        _, radius = bbox_metrics_world(meshes)
        tris = sum(triangle_count(obj) for obj in meshes)
    except Exception as exc:
        reason = (type(exc).__name__ + ": " + str(exc)).replace("\n", " ")
        if len(reason) > 80:
            reason = reason[:77] + "..."
        log("VERIFY FAILED file=" + output_name + " reason=" + reason)
        return None
    tri_flag = " TRI_FLAG=HIGH" if tris > TRI_FLAG_LIMIT else ""
    radius_flag = " RADIUS_OFF" if abs(radius - 1.0) > 0.01 else ""
    failed = bool(tri_flag or radius_flag)
    log(
        ("VERIFY FAILED" if failed else "VERIFY")
        + " file=" + output_name
        + " radius=" + format(radius, ".6f")
        + " tris=" + str(tris)
        + tri_flag + radius_flag
    )
    if failed:
        return None
    return radius, tris


def main():
    os.makedirs(OUT_DIR, exist_ok=True)
    failures = []
    for output_name, candidates in SPECS:
        if export_model(output_name, candidates) is None:
            failures.append(output_name)
    for output_name, _ in SPECS:
        if output_name in failures:
            continue
        if not verify_output(output_name):
            failures.append(output_name)
    if failures:
        log("DONE with failures: " + ", ".join(failures))
        sys.exit(1)
    log("DONE all models exported and verified")


if __name__ == "__main__":
    main()

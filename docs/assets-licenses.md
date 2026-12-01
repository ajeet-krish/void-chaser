# Asset Licenses

Last updated: 2026-12-01

Full source packs live in assets/ (gitignored); only the normalized outputs ship in public/models/.

| Asset | Output file | Source pack | Source file | License | Modifications |
|-------|-------------|-------------|-------------|---------|---------------|
| Coin | public/models/coin-crystal.glb | Crystal Pack (user provided) | assets/Crystal Pack-glb/Crystal-Ftu5CcnxFZ.glb | CC0 (user-provided pack, stated CC0 at intake; no license file in pack) | joined, recentered, scaled to unit bounding radius |
| Boost | public/models/boost-bolt.glb | Ultimate Space Kit (March 2023) | assets/Ultimate Space Kit - March 2023/Items/GLTF/Pickup_Thunder.gltf | CC0 1.0 (Quaternius, verified in pack License.txt) | joined, recentered, scaled to unit bounding radius |
| Asteroid | public/models/asteroid-rock.glb | Ultimate Space Kit (March 2023) | assets/Ultimate Space Kit - March 2023/Environment/GLTF/Rock_2.gltf | CC0 1.0 (Quaternius, verified in pack License.txt) | joined, recentered, scaled to unit bounding radius |
| Satellite | public/models/satellite-dish.glb | Ultimate Space Kit (March 2023) | assets/Ultimate Space Kit - March 2023/Environment/GLTF/Roof_Radar.gltf | CC0 1.0 (Quaternius, verified in pack License.txt) | joined, recentered, scaled to unit bounding radius |
| Debris | public/models/debris-panel.glb | Ultimate Space Kit (March 2023) | assets/Ultimate Space Kit - March 2023/Environment/GLTF/SolarPanel_Structure.gltf | CC0 1.0 (Quaternius, verified in pack License.txt) | joined, recentered, scaled to unit bounding radius |

Outputs are produced by tools/export_glb.sh, which applies all transforms, joins the meshes, recenters the origin to the geometry center, and scales uniformly so its bounding-box half diagonal equals 1.0; the runtime loader re-normalizes defensively with the vertex bounding sphere. Materials are kept as shipped by the pack; the game tints per instance.

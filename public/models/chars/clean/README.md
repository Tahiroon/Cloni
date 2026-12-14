# THERASON characters (Rocketbox base, cleaned)
Source: Microsoft Rocketbox (MIT, see LICENSE-ROCKETBOX.md — keep notice in product),
GLB conversions rocketbox-threejs v0.1.3 mid LOD.
Cleanup (process2.mjs): vibrant color grade, clothing split into tintable
MAT_Top/MAT_Bottom/MAT_Shoes (grey cloth texture x material color = outfit color,
change at runtime in Three.js), face morphs reduced 67->8 (blink/smile/jaw/frown/brow),
normal maps 512, roughness texture dropped, meshopt. Sizes 296-739KB (was 726-1168KB).
Characters: CHR_YoungMan 1.804m, CHR_WomanAbaya 1.737m, CHR_OlderMan 1.796m,
CHR_BlueShirtMan 1.826m, CHR_Boy 1.433m, CHR_Doctor 1.796m. 80 bones each.
Animations: shared ../anims/rocketbox-anims-{male,female}.glb (25 clips: idle/walk/
stroll/sit/stand/talk/wave...), bind by bone name; loader needs MeshoptDecoder.
Verified Three.js 0.187 headless: row + tint variants + walk, no errors.
Pending: physio exercise clips, skin-tone variants, real phone test, outfit meshes
(true garment swap needs separate fitted meshes; color change works now).

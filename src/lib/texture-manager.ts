// Shared TextureManager instance so every scene component loads each photo
// texture exactly once. The canvas and the parade both import from here.
import { TextureManager } from "./textures";

export const textureManager = new TextureManager();

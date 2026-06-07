export const SCENE_MODES = ['playable', 'decoration'] as const;
export type SceneMode = (typeof SCENE_MODES)[number];

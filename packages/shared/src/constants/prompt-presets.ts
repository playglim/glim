export interface PromptPreset {
  id: string;
  name: string;
  stylePrompt: string;
  themePrompt: string;
  /** Scene description used only when generating the preview image. */
  previewScene: string;
}

export const PROMPT_PRESETS: readonly PromptPreset[] = [
  {
    id: 'dark-forest',
    name: 'Pixel Dark Forest',
    stylePrompt:
      'Pixel art, 32px tile resolution, limited moody palette of deep greens and blues, crisp 1px outlines, soft dithering for gradients',
    themePrompt:
      'Ancient dark forest at night, dense twisted trees, glowing mushrooms and fireflies, drifting fog, mossy roots and stones',
    previewScene:
      'A winding forest path between huge gnarled tree trunks, faint moonlight breaking through the canopy, fireflies hovering above ferns',
  },
  {
    id: 'neon-city',
    name: 'Neon City',
    stylePrompt:
      'Cyberpunk digital painting, high contrast neon glow, wet reflective surfaces, cinematic lighting, sharp detail',
    themePrompt:
      'Rainy futuristic megacity at night, holographic billboards, narrow alleys, steam vents, tangled cables overhead',
    previewScene:
      'A neon-lit alley with glowing signs in pink and cyan, rain puddles reflecting the lights, a noodle stand under an awning',
  },
  {
    id: 'desert-ruins',
    name: 'Watercolor Desert Ruins',
    stylePrompt:
      'Loose watercolor painting, warm sandy palette, soft bleeding edges, visible paper texture, sun-washed light',
    themePrompt:
      'Vast desert with crumbling ancient ruins, broken sandstone columns, rolling dunes, scattered palm oases, heat haze',
    previewScene:
      'Half-buried temple ruins among golden dunes, two weathered columns casting long shadows, a distant caravan under a pale sky',
  },
  {
    id: 'underwater-grotto',
    name: 'Underwater Grotto',
    stylePrompt:
      'Soft painterly style, luminous turquoise and violet palette, volumetric god rays, gentle gradients, dreamy atmosphere',
    themePrompt:
      'Deep underwater cave world, coral gardens, bioluminescent plants, drifting bubbles, schools of small fish, sunken wrecks',
    previewScene:
      'A glowing grotto with coral arches, light shafts piercing the blue water, jellyfish drifting between rock pillars',
  },
  {
    id: 'snowy-peaks',
    name: 'Low-Poly Snowy Peaks',
    stylePrompt:
      'Low-poly 3D render look, flat shaded triangles, cool pastel palette, clean silhouettes, subtle ambient occlusion',
    themePrompt:
      'High mountain range in winter, snowy peaks, pine forests, frozen lakes, wooden cabins, crisp clear air',
    previewScene:
      'A frozen lake below jagged low-poly peaks, scattered pines heavy with snow, a small cabin with smoke rising from the chimney',
  },
  {
    id: 'lava-caves',
    name: 'Lava Caves',
    stylePrompt:
      'Dark fantasy concept art, dramatic orange-on-black contrast, glowing emissive accents, rough painterly texture',
    themePrompt:
      'Volcanic underground caverns, rivers of lava, basalt columns, ember particles in the air, obsidian rock formations',
    previewScene:
      'A basalt bridge spanning a glowing lava river, embers rising into the dark, jagged obsidian spikes framing the scene',
  },
  {
    id: 'candy-kingdom',
    name: 'Candy Kingdom',
    stylePrompt:
      'Bright cartoon style, bold outlines, saturated bubblegum palette, glossy highlights, playful rounded shapes',
    themePrompt:
      'Whimsical candy land, chocolate rivers, lollipop trees, frosting-covered hills, gingerbread houses, gumdrop stones',
    previewScene:
      'A candy village street with gingerbread houses, a chocolate stream crossed by a candy-cane bridge, lollipop trees along the path',
  },
  {
    id: 'autumn-village',
    name: 'Storybook Autumn Village',
    stylePrompt:
      'Cel-shaded illustration, warm autumn palette of amber and rust, clean ink outlines, flat shadow shapes, storybook feel',
    themePrompt:
      'Cozy rural village in autumn, falling leaves, pumpkin fields, timber-framed cottages, winding dirt roads, harvest decorations',
    previewScene:
      'A village lane lined with maple trees shedding red leaves, cottages with smoking chimneys, pumpkins stacked by wooden fences',
  },
];

export type AvatarCreatorSourceId = 'humanforge' | 'makehuman-web-studio' | 'lurax-character-creator' | 'capybara3d';

export interface AvatarCreatorSource {
  id: AvatarCreatorSourceId;
  name: string;
  repository: string;
  role: 'asset-source' | 'authoring-tool';
  importFormats: readonly ('glb' | 'gltf' | 'vrm')[];
  integration: 'build-assets' | 'external-authoring' | 'external-export';
  licenseStatus: 'approved-assets-only' | 'review-required' | 'permission-required';
  notes: string;
}

/**
 * External creator projects are treated as source/authoring tools, not runtime
 * dependencies. Only individually licensed, normalized assets may enter the
 * LoftLife wardrobe or avatar runtime.
 */
export const AVATAR_CREATOR_SOURCES: readonly AvatarCreatorSource[] = [
  {
    id: 'humanforge',
    name: 'HumanForge',
    repository: 'https://github.com/abdulrehman043/humanforge',
    role: 'asset-source',
    importFormats: ['glb'],
    integration: 'build-assets',
    licenseStatus: 'approved-assets-only',
    notes: 'MIT SDK; its documented MakeHuman/MPFB and listed community model assets are CC0. Build and import the 3D human package only; keep item-level source and license metadata.',
  },
  {
    id: 'makehuman-web-studio',
    name: 'MakeHuman Web Studio',
    repository: 'https://github.com/jontechlabs/makehuman-web',
    role: 'authoring-tool',
    importFormats: ['glb', 'gltf'],
    integration: 'external-authoring',
    licenseStatus: 'review-required',
    notes: 'The application is AGPL-3.0 and alpha. Do not vendor its application code into LoftLife. Its separately published MakeHuman core bundle is stated to be CC0; validate each exported asset and rig before import.',
  },
  {
    id: 'lurax-character-creator',
    name: 'Lurax Character Creator',
    repository: 'https://github.com/Lurax14/character-creator',
    role: 'authoring-tool',
    importFormats: ['glb'],
    integration: 'external-export',
    licenseStatus: 'review-required',
    notes: 'A browser GLB assembler with no sample parts bundled. Use only original or separately licensed parts and verify the repository license before reusing its code.',
  },
  {
    id: 'capybara3d',
    name: 'Capybara 3D',
    repository: 'https://github.com/GamesRedone/Capybara3D',
    role: 'authoring-tool',
    importFormats: ['glb', 'vrm'],
    integration: 'external-export',
    licenseStatus: 'permission-required',
    notes: 'Its repository describes a creator using a separate Games Redone asset library and states Games Redone copyright/all rights reserved. Do not copy its code or asset library; only accept exports whose creator has rights to provide them.',
  },
] as const;

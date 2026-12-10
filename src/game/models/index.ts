import * as THREE from 'three';
import type { FurnitureCatalogItem } from '../types';
import { DEFAULT_KIT_OPTIONS, type KitOptions } from './helpers';
import {
  buildArchway,
  buildBeam,
  buildBlinds,
  buildBuiltInShelf,
  buildCeiling,
  buildCeilingFixture,
  buildColumn,
  buildDoor,
  buildElevator,
  buildEscalator,
  buildFence,
  buildFloorSlab,
  buildGate,
  buildGround,
  buildHalfWall,
  buildPartition,
  buildPlatform,
  buildPorch,
  buildRailing,
  buildRoof,
  buildStairs,
  buildStorefront,
  buildStreetFurniture,
  buildTrim,
  buildWall,
  buildWindow,
  buildCurvedWall,
  buildCornerWall,
} from './structure';
import {
  buildArtPlinth,
  buildBarGlassware,
  buildBoothSeating,
  buildCoatCheck,
  buildCommercialFridge,
  buildCookingLine,
  buildCounter,
  buildDiningTable,
  buildDisplayCase,
  buildDjBooth,
  buildFittingRoom,
  buildGymEquipment,
  buildHookah,
  buildLightingFixtures,
  buildLightTruss,
  buildLuggageCart,
  buildMannequin,
  buildMedicalBed,
  buildMicStand,
  buildOfficeMachine,
  buildPhotoBackdrop,
  buildPodium,
  buildPortablePartition,
  buildRecordingConsole,
  buildSalonChair,
  buildSalonStation,
  buildScreenFixture,
  buildShoeDisplay,
  buildShelvingUnit,
  buildSpeaker,
  buildStageLight,
  buildWaitArea,
  buildWeddingArch,
  buildEventSeating,
} from './venue';
import {
  buildBush,
  buildGazebo,
  buildOutdoorKitchen,
  buildPlanter,
  buildPlayground,
  buildPublicBench,
  buildSculpture,
  buildTree,
  buildUmbrella,
  buildWaterFeature,
} from './outdoor';
import { buildCar, buildTwoWheeler } from './vehicles';
import {
  buildBathShelf,
  buildBathShower,
  buildBathToilet,
  buildBathTowelRail,
  buildBathTub,
  buildBathVanity,
  buildBathVanityMirror,
  buildBathWallMirror,
  buildHomeArmchair,
  buildHomeBookcase,
  buildHomeCoffeeTable,
  buildHomeMediaConsole,
  buildHomePouf,
  buildHomeRug,
  buildHomeSideTable,
  buildHomeSofa,
  buildHomeTv,
  buildKitchenDishwasher,
  buildKitchenFridge,
  buildKitchenHood,
  buildKitchenIsland,
  buildKitchenRange,
  buildKitchenSinkCabinet,
  buildKitchenStool,
} from './home';
import {
  buildNatureTree,
  buildNatureShrub,
  buildNatureFlowers,
  buildNatureBoulder,
  buildNatureSteppingStone,
  buildNatureHerbPlanter,
  buildNatureGrass,
} from './nature';
import {
  buildShopBlock,
  buildRoofModule,
  buildAwningBox,
  buildShutterBay,
  buildDoorBay,
  buildRailUpstand,
  buildTankPedestal,
  buildWindowBay,
} from './exteriors';
import {
  buildRooftopAgaveTrough,
  buildRooftopFicus,
  buildRooftopGrill,
  buildRooftopUmbrella,
  buildRooftopFirePit,
  buildRooftopFestoonPole,
} from './rooftop';
import { buildInteriorDoor, buildOpenStair, buildTimberBaseRail, buildBarRail } from './interiorKit';
import { buildDecorPlant, buildDecorHangingPlant, buildDecorSpeaker, buildDecorLowTable, buildDecorWallClock } from './decorKit';
import { buildWorldLight } from './lightingKit';
import { buildDiningKit } from './diningKit';
import { buildOfficeKit } from './officeKit';
import {
  buildArchedFloorMirror,
  buildFoldedBlanketStack,
  buildOakPlatformBed,
  buildOpenNightstand,
  buildPanelLegDesk,
  buildRectangularWallMirror,
  buildShellDiningChair,
  buildThreeDrawerDresser,
  buildThrowPillow,
  buildTwoDoorWardrobe,
  buildUpholsteredBench,
  buildUpholsteredPlatformBed,
  buildWovenLaundryBasket,
} from './bedroom';
import {
  buildFirePit,
  buildGlassBalustrade,
  buildPatioArmchair,
  buildPatioSofa,
  buildPatioTable,
  buildPatioUmbrella,
  buildStringLights,
  buildSunLounger,
  buildTroughPlanter,
} from './patio';
import {
  buildBarCounter,
  buildBarStool,
  buildBottleShelf,
  buildClubSofa,
  buildClubStairs,
  buildCocktailTable,
  buildDjBooth as buildClubDjBooth,
  buildDjDeck,
  buildPaSpeaker,
  buildStagePlatform,
  buildStageSpot,
  buildStanchion,
} from './club';
import {
  buildBoulder,
  buildFlowerShrub,
  buildGrassTuft,
  buildHerbPlanter,
  buildPlantingShrub,
  buildPlantingTree,
  buildSteppingStone,
} from './landscape';
import {
  buildArtPrint,
  buildDesktopPc,
  buildGameController,
  buildHangingPlant,
  buildHouseplant,
  buildSideStool,
  buildSquiggleSculpture,
  buildWoodenBowl,
} from './decor';
import {
  buildAwning,
  buildBikeRack,
  buildBollard,
  buildBusShelter,
  buildCityBuilding,
  buildDoorFrame,
  buildEntryDoor,
  buildFenceSection,
  buildFireHydrant,
  buildFloorGrate,
  buildFloorPanel,
  buildGlassRail,
  buildGroundTile,
  buildLitterBin,
  buildMailbox,
  buildParkBench,
  buildParapetRoof,
  buildPlinth,
  buildRollerShutter,
  buildRooftopRail,
  buildStairKit,
  buildStorefrontModule,
  buildStreetLamp,
  buildStreetSign,
  buildTrafficLight,
  buildWallPanel,
  buildWaterTank,
} from './cityKit';
import {
  buildBathroomFixture,
  buildBookStack,
  buildCandleSet,
  buildCloset,
  buildClock,
  buildCurtainSet,
  buildDecoVaseSingle,
  buildDeskAccessories,
  buildDeskLampSet,
  buildFramedArt,
  buildKitchenDetail,
  buildLaundry,
  buildMirror,
  buildNeonSign,
  buildPlantTrio,
  buildRug,
  buildSmallSculpture,
  buildSmartPanel,
  buildSpeakerShelf,
  buildTelevision,
  buildVaseSet,
} from './props';

type Builder = (params: Record<string, any>, opts: KitOptions) => THREE.Group;

/**
 * Every expanded catalog model kind. A catalog item names a kind plus
 * parameters; the preview pipeline and the in-game builder both resolve the
 * model through this one registry, so a preview can never come from a model the
 * game does not build.
 */
export const MODEL_BUILDERS: Record<string, Builder> = {
  // Construction
  wall: buildWall,
  curved_wall: buildCurvedWall,
  corner_wall: buildCornerWall,
  half_wall: buildHalfWall,
  partition: buildPartition,
  storefront: buildStorefront,
  column: buildColumn,
  beam: buildBeam,
  archway: buildArchway,
  trim: buildTrim,
  built_in_shelf: buildBuiltInShelf,
  floor_slab: buildFloorSlab,
  ceiling: buildCeiling,
  ceiling_fixture: buildCeilingFixture,
  stairs: buildStairs,
  railing: buildRailing,
  platform: buildPlatform,
  escalator: buildEscalator,
  elevator: buildElevator,
  door: buildDoor,
  window: buildWindow,
  blinds: buildBlinds,
  roof: buildRoof,
  fence: buildFence,
  gate: buildGate,
  porch: buildPorch,
  ground: buildGround,
  street_furniture: buildStreetFurniture,

  // Commercial and hospitality
  counter: buildCounter,
  shelving_unit: buildShelvingUnit,
  commercial_fridge: buildCommercialFridge,
  cooking_line: buildCookingLine,
  dining_table: buildDiningTable,
  booth_seating: buildBoothSeating,
  wait_area: buildWaitArea,
  bar_glassware: buildBarGlassware,
  coat_check: buildCoatCheck,
  luggage_cart: buildLuggageCart,
  fitting_room: buildFittingRoom,
  mannequin: buildMannequin,
  shoe_display: buildShoeDisplay,
  display_case: buildDisplayCase,
  salon_station: buildSalonStation,
  salon_chair: buildSalonChair,
  gym_equipment: buildGymEquipment,
  office_machine: buildOfficeMachine,
  medical_bed: buildMedicalBed,
  recording_console: buildRecordingConsole,
  art_plinth: buildArtPlinth,
  portable_partition: buildPortablePartition,

  // Nightlife and events
  dj_booth: buildDjBooth,
  speaker: buildSpeaker,
  mic_stand: buildMicStand,
  stage_light: buildStageLight,
  light_truss: buildLightTruss,
  screen_fixture: buildScreenFixture,
  lighting_fixture: buildLightingFixtures,
  hookah: buildHookah,
  wedding_arch: buildWeddingArch,
  event_seating: buildEventSeating,
  photo_backdrop: buildPhotoBackdrop,
  podium: buildPodium,

  // Outdoor
  tree: buildTree,
  bush: buildBush,
  planter: buildPlanter,
  water_feature: buildWaterFeature,
  gazebo: buildGazebo,
  outdoor_kitchen: buildOutdoorKitchen,
  playground: buildPlayground,
  public_bench: buildPublicBench,
  sculpture: buildSculpture,
  umbrella: buildUmbrella,

  // Vehicles
  car: buildCar,
  two_wheeler: buildTwoWheeler,

  // Interior props
  rug: buildRug,
  vase_set: buildVaseSet,
  deco_vase: buildDecoVaseSingle,
  book_stack: buildBookStack,
  framed_art: buildFramedArt,
  mirror: buildMirror,
  clock: buildClock,
  plant_trio: buildPlantTrio,
  television: buildTelevision,
  speaker_shelf: buildSpeakerShelf,
  neon_sign: buildNeonSign,
  smart_panel: buildSmartPanel,
  curtain_set: buildCurtainSet,
  candle_set: buildCandleSet,
  small_sculpture: buildSmallSculpture,
  kitchen_detail: buildKitchenDetail,
  bathroom_fixture: buildBathroomFixture,
  laundry: buildLaundry,
  closet: buildCloset,
  desk_lamp_set: buildDeskLampSet,
  desk_accessories: buildDeskAccessories,

  // Essentials bedroom set
  bed_upholstered_platform: buildUpholsteredPlatformBed,
  bed_oak_platform: buildOakPlatformBed,
  dresser_three_drawer: buildThreeDrawerDresser,
  wardrobe_two_door: buildTwoDoorWardrobe,
  nightstand_open: buildOpenNightstand,
  floor_mirror_arched: buildArchedFloorMirror,
  wall_mirror_rectangular: buildRectangularWallMirror,
  desk_panel_legs: buildPanelLegDesk,
  chair_shell_dining: buildShellDiningChair,
  laundry_basket_woven: buildWovenLaundryBasket,
  bench_upholstered: buildUpholsteredBench,
  throw_pillow: buildThrowPillow,
  folded_blanket_stack: buildFoldedBlanketStack,

  // Outdoor living
  patio_table: buildPatioTable,
  patio_armchair: buildPatioArmchair,
  patio_sofa: buildPatioSofa,
  sun_lounger: buildSunLounger,
  fire_pit: buildFirePit,
  patio_umbrella: buildPatioUmbrella,
  trough_planter: buildTroughPlanter,
  glass_balustrade: buildGlassBalustrade,
  string_lights: buildStringLights,

  // Nightclub and stage
  bar_counter: buildBarCounter,
  bottle_shelf: buildBottleShelf,
  bar_stool: buildBarStool,
  club_dj_booth: buildClubDjBooth,
  dj_deck: buildDjDeck,
  stage_platform: buildStagePlatform,
  club_stairs: buildClubStairs,
  stanchion_pair: buildStanchion,
  club_sofa: buildClubSofa,
  cocktail_table: buildCocktailTable,
  pa_speaker: buildPaSpeaker,
  stage_spot: buildStageSpot,

  // Landscaping
  planting_tree: buildPlantingTree,
  planting_shrub: buildPlantingShrub,
  flower_shrub: buildFlowerShrub,
  boulder: buildBoulder,
  stepping_stone: buildSteppingStone,
  herb_planter: buildHerbPlanter,
  grass_tuft: buildGrassTuft,
  nature_tree: buildNatureTree,
  nature_shrub: buildNatureShrub,
  nature_flowers: buildNatureFlowers,
  nature_boulder: buildNatureBoulder,
  nature_stepping_stone: buildNatureSteppingStone,
  nature_herb_planter: buildNatureHerbPlanter,
  nature_grass: buildNatureGrass,
  ext_shop_block: buildShopBlock,
  ext_roof: buildRoofModule,
  ext_awning: buildAwningBox,
  ext_shutter_bay: buildShutterBay,
  ext_door_bay: buildDoorBay,
  ext_rail_upstand: buildRailUpstand,
  ext_tank_pedestal: buildTankPedestal,
  ext_window_bay: buildWindowBay,
  rooftop_agave_trough: buildRooftopAgaveTrough,
  rooftop_ficus: buildRooftopFicus,
  rooftop_grill: buildRooftopGrill,
  rooftop_umbrella: buildRooftopUmbrella,
  rooftop_fire_pit: buildRooftopFirePit,
  rooftop_festoon_pole: buildRooftopFestoonPole,
  interior_door: buildInteriorDoor,
  open_stair: buildOpenStair,
  timber_base_rail: buildTimberBaseRail,
  bar_rail: buildBarRail,
  decor_wall_clock: buildDecorWallClock,
  decor_plant: buildDecorPlant,
  decor_hanging_plant: buildDecorHangingPlant,
  decor_speaker: buildDecorSpeaker,
  decor_low_table: buildDecorLowTable,
  world_light: buildWorldLight,
  dining_kit: buildDiningKit,
  office_kit: buildOfficeKit,

  // Indoor plants and objects
  houseplant: buildHouseplant,
  hanging_plant: buildHangingPlant,
  art_print: buildArtPrint,
  desktop_pc: buildDesktopPc,
  game_controller: buildGameController,
  side_stool: buildSideStool,
  wooden_bowl: buildWoodenBowl,
  squiggle_sculpture: buildSquiggleSculpture,

  // City kit
  storefront_module: buildStorefrontModule,
  city_building: buildCityBuilding,
  awning: buildAwning,
  water_tank: buildWaterTank,
  roller_shutter: buildRollerShutter,
  entry_door: buildEntryDoor,
  rooftop_rail: buildRooftopRail,
  parapet_roof: buildParapetRoof,
  street_lamp: buildStreetLamp,
  traffic_light: buildTrafficLight,
  park_bench: buildParkBench,
  litter_bin: buildLitterBin,
  fire_hydrant: buildFireHydrant,
  bus_shelter: buildBusShelter,
  mailbox: buildMailbox,
  street_sign: buildStreetSign,
  bike_rack: buildBikeRack,
  bollard: buildBollard,
  fence_section: buildFenceSection,
  ground_tile: buildGroundTile,
  wall_panel: buildWallPanel,
  floor_panel: buildFloorPanel,
  stair_kit: buildStairKit,
  glass_rail: buildGlassRail,
  plinth: buildPlinth,
  door_frame: buildDoorFrame,
  floor_grate: buildFloorGrate,

  // World Asset Pack: living room (sheet 02)
  home_sofa: buildHomeSofa,
  home_armchair: buildHomeArmchair,
  home_coffee_table: buildHomeCoffeeTable,
  home_media_console: buildHomeMediaConsole,
  home_tv: buildHomeTv,
  home_bookcase: buildHomeBookcase,
  home_side_table: buildHomeSideTable,
  home_rug: buildHomeRug,
  home_pouf: buildHomePouf,

  // World Asset Pack: kitchen and bath (sheet 04)
  kitchen_island_unit: buildKitchenIsland,
  kitchen_fridge_steel: buildKitchenFridge,
  kitchen_range_steel: buildKitchenRange,
  kitchen_sink_cabinet: buildKitchenSinkCabinet,
  kitchen_counter_stool: buildKitchenStool,
  kitchen_chimney_hood: buildKitchenHood,
  kitchen_dishwasher_steel: buildKitchenDishwasher,
  bath_toilet: buildBathToilet,
  bath_shower_cubicle: buildBathShower,
  bath_vanity_unit: buildBathVanity,
  bath_wall_mirror: buildBathWallMirror,
  bath_vanity_mirror: buildBathVanityMirror,
  bath_tub_freestanding: buildBathTub,
  bath_towel_rail: buildBathTowelRail,
  bath_shelf_bottles: buildBathShelf,
};

/** Bump when a builder's geometry changes so previews are marked for review. */
export const MODEL_KIT_VERSION = 1;

export function hasModelKind(kind: string): boolean {
  return Object.hasOwn(MODEL_BUILDERS, kind);
}

/**
 * Build the actual 3D model for a catalog entry. Returns null when the entry
 * has no model, which the catalog treats as "incomplete" rather than showing a
 * stand-in image.
 */
export function buildCatalogModel(
  item: Pick<FurnitureCatalogItem, 'model' | 'defaultColor' | 'mount'>,
  opts: Partial<KitOptions> = {}
): THREE.Group | null {
  const kind = item.model?.kind;
  if (!kind || !hasModelKind(kind)) return null;
  const group = MODEL_BUILDERS[kind](item.model?.params ?? {}, {
    ...DEFAULT_KIT_OPTIONS,
    color: opts.color ?? item.defaultColor,
    active: opts.active ?? false,
    isGhost: opts.isGhost ?? false,
    isSoftwareGl: opts.isSoftwareGl ?? false,
  });
  group.userData.catalogId = (item as { id?: string }).id;
  group.userData.modelKind = kind;
  return group;
}

/** Camera framing per category so flat pieces read clearly and walls stand up. */
export function previewAngleFor(item: Pick<FurnitureCatalogItem, 'category' | 'model' | 'layer'>) {
  const kind = item.model?.kind ?? '';
  if (
    kind === 'rug' ||
    kind === 'floor_slab' ||
    kind === 'ground' ||
    kind === 'ceiling' ||
    kind === 'dance_floor' ||
    kind === 'ground_tile' ||
    kind === 'floor_panel' ||
    kind === 'stepping_stone' ||
    kind === 'nature_stepping_stone' ||
    kind === 'floor_grate' ||
    kind === 'home_rug'
  ) {
    return { yaw: -18, pitch: 58 };
  }
  if (
    kind === 'wall' ||
    kind === 'door' ||
    kind === 'window' ||
    kind === 'blinds' ||
    kind === 'framed_art' ||
    kind === 'mirror' ||
    kind === 'neon_sign' ||
    kind === 'curtain_set' ||
    kind === 'storefront' ||
    kind === 'trim' ||
    kind === 'built_in_shelf' ||
    kind === 'wall_mirror_rectangular' ||
    kind === 'storefront_module' ||
    kind === 'wall_panel' ||
    kind === 'art_print' ||
    kind === 'entry_door' ||
    kind === 'door_frame' ||
    kind === 'roller_shutter' ||
    kind === 'glass_rail' ||
    kind === 'rooftop_rail' ||
    kind === 'fence_section' ||
    kind === 'awning' ||
    kind === 'street_sign' ||
    kind === 'bath_wall_mirror' ||
    kind === 'bath_towel_rail' ||
    kind === 'bath_shelf_bottles' ||
    kind === 'kitchen_chimney_hood' ||
    kind === 'ext_window_bay' ||
    kind === 'interior_door' ||
    kind === 'decor_wall_clock' ||
    kind === 'ext_shop_block' ||
    kind === 'ext_shutter_bay' ||
    kind === 'ext_door_bay' ||
    kind === 'ext_awning'
  ) {
    return { yaw: -24, pitch: 12 };
  }
  if (kind === 'ceiling_fixture' || kind === 'lighting_fixture') {
    return { yaw: -28, pitch: 26 };
  }
  if (
    kind === 'car' ||
    kind === 'two_wheeler' ||
    kind === 'stairs' ||
    kind === 'escalator' ||
    item.category === 'vehicles'
  ) {
    // These models run along Z, so the default 3/4 angle would look at the nose.
    return { yaw: -122, pitch: 22 };
  }
  return { yaw: -32, pitch: 18 };
}

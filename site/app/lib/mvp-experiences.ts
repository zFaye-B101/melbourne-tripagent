import type { ParsedTripRequest, Poi } from './planner';

export function withMvpProfile(request: ParsedTripRequest, natureExhibitionsAccepted: boolean): ParsedTripRequest {
  if (request.days !== 2 || request.pace !== 'relaxed' || request.origin.refId !== 'mel-cbd-proxy-flinders'
    || request.interests.length !== 1 || !['art', 'nature'].includes(request.interests[0])) return request;
  return { ...request, mvpProfile: request.interests[0] as MvpProfile, natureExhibitionsAccepted };
}

export type MvpProfile = 'art' | 'nature';
export const MVP_DEFAULT_PAIRS: Record<MvpProfile, readonly (readonly string[])[]> = {
  art: [
    ['mel-arts-ngv-international', 'mel-australian-centre-for-contemporary-art-7e8696e7'],
    ['mel-the-ian-potter-centre-ngv-australia-c0222b6f', 'mel-cbd-acmi'],
  ],
  nature: [
    ['mel-south-royal-botanic-gardens', 'mel-birrarung-marr-56a2e583'],
    ['mel-east-fitzroy-gardens', 'mel-carlton-melbourne-museum'],
  ],
};

const NATURE_CONTENT: Record<string, { theme: string; reason: string }> = {
  'mel-south-royal-botanic-gardens': { theme: 'plants', reason: '植物收藏与园林观察，作为当天的核心自然体验。' },
  'mel-birrarung-marr-56a2e583': { theme: 'river', reason: '从植物或园艺转向雅拉河水岸，增加不同的城市自然视角。' },
  'mel-east-fitzroy-gardens': { theme: 'garden', reason: '榆树步道与城市园艺，和自然科学展览形成不同内容。' },
  'mel-carlton-melbourne-museum': { theme: 'science', reason: '已接受付费自然展览：关注 Our Wondrous Planet 与 Triceratops 的生态和生命历史内容；展厅开放待按日期核实。' },
  'mel-carlton-gardens-south-46d0249e': { theme: 'garden', reason: '城市花园与林荫景观，作为自然展览前后的户外体验。' },
  'mel-flagstaff-gardens-d5d3be7b': { theme: 'garden', reason: '城市花园与散步，补充室内自然展览的户外体验。' },
  'mel-alexandra-gardens-54764d2c': { theme: 'river', reason: '河畔花园与散步，提供植物园之外的水岸视角。' },
  'mel-docklands-park-80a8dcf4': { theme: 'river', reason: '水岸绿地与散步；衔接更远，需保留交通预算。' },
};

export function mvpExperience(poi: Poi, profile: MvpProfile): { theme: string; reason: string; replacementOnly?: boolean } | null {
  if (profile === 'nature') return NATURE_CONTENT[poi.id] ?? null;
  if (poi.id === 'mel-cbd-state-library') return { theme: 'architecture', replacementOnly: true, reason: '替换选项：在另一站艺术主体验之外，增加历史图书馆与建筑观察；此处不作为美术展览。' };
  const facets = poi.experienceProfile?.facets ?? [];
  if (!facets.includes('museum_exhibition') || poi.category !== 'art_culture') return null;
  return { theme: poi.experienceProfile?.primary ?? poi.id,
    reason: `${poi.experienceProfile?.primary ?? '艺术体验'}，与另一站的艺术内容形成补充。` };
}

export function mvpPairHasContent(pois: Poi[], profile: MvpProfile): boolean {
  if (pois.length !== 2 || pois[0].id === pois[1].id) return false;
  const experiences = pois.map((poi) => mvpExperience(poi, profile));
  if (experiences.some((item) => item === null)) return false;
  if (experiences[0]!.theme === experiences[1]!.theme) return false;
  if (profile === 'nature') return experiences.some((item) => ['plants', 'science'].includes(item!.theme));
  // This threshold only qualifies the small two-stop MVP art combinations;
  // it does not redefine completeness for the legacy 1–3 day planner.
  return pois.reduce((sum, poi) => sum + poi.suggestedMinutes, 0) >= 180;
}

export type MaterialPreset = { id:string; label:string; k:number; rho:number; cp:number; note:string };

/**
 * Approximate room-temperature reference values for preliminary comparison.
 * Actual properties vary with alloy, temper, product form and temperature.
 * These presets are not certified material data.
 */
export const MATERIALS:MaterialPreset[] = [
  {id:"al-6061",label:"알루미늄 6061-T6",k:167,rho:2700,cp:896,note:"일반 구조용 알루미늄 합금 대표값"},
  {id:"cu-c110",label:"구리 C110",k:390,rho:8940,cp:385,note:"전기동 대표값"},
  {id:"ss-304",label:"스테인리스 304",k:16.2,rho:8000,cp:500,note:"오스테나이트계 스테인리스 대표값"},
  {id:"steel-low",label:"저탄소강",k:54,rho:7850,cp:486,note:"일반 저탄소강 근사값"},
  {id:"brass",label:"황동",k:109,rho:8500,cp:380,note:"일반 황동 근사값"},
  {id:"al-1050",label:"순알루미늄 1050",k:222,rho:2705,cp:900,note:"고순도 알루미늄 대표값"}
];

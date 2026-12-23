import {describe,expect,it} from 'vitest';
import {solve,solveSteady,type Params} from './solver';
const base:Params={nx:21,ny:15,width:.1,height:.06,k:180,rho:2700,cp:900,power:80000,ambient:25,initial:25,dt:.0001,steps:100,edge:1,h:12,sourceX:50,sourceY:50,sourceW:30,sourceH:25};
describe('THERMOSCOPE heat solver',()=>{
 it('solves the application default steady case within the default iteration budget',()=>{
  const defaults:Params={nx:61,ny:41,width:.12,height:.08,k:205,rho:2700,cp:900,power:180000,ambient:25,initial:25,dt:.005,steps:500,edge:2,h:12,sourceX:50,sourceY:50,sourceW:30,sourceH:25};
  const r=solveSteady(defaults,{maxIterations:500000,residualTolerance:1e-6});
  expect(Number.isFinite(r.max)).toBe(true);
  expect(r.iterations).toBeLessThan(500000);
 },30000);

 it('keeps fixed-temperature boundaries at ambient temperature',()=>{const r=solveSteady(base);for(let x=0;x<base.nx;x++){expect(r.field[x]).toBeCloseTo(base.ambient,5);expect(r.field[(base.ny-1)*base.nx+x]).toBeCloseTo(base.ambient,5);}for(let y=0;y<base.ny;y++){expect(r.field[y*base.nx]).toBeCloseTo(base.ambient,5);expect(r.field[y*base.nx+base.nx-1]).toBeCloseTo(base.ambient,5);}expect(r.max).toBeGreaterThan(base.ambient);});
 it('solves a convective steady boundary with finite temperatures',()=>{const r=solveSteady({...base,edge:2});expect(Number.isFinite(r.max)).toBe(true);expect(r.max).toBeGreaterThan(base.ambient);expect(r.min).toBeGreaterThanOrEqual(base.ambient-1e-4);});
 it('couples convective boundary nodes to adjacent interior cells',()=>{const r=solveSteady({...base,edge:2});const row=Math.floor(base.ny/2)*base.nx;expect(r.field[row+1]).toBeGreaterThan(r.field[row]);expect(r.field[row+base.nx-2]).toBeGreaterThan(r.field[row+base.nx-1]);});
 it('preserves mirror symmetry for a centered heat source',()=>{const p={...base,edge:2};const r=solveSteady(p);for(let y=0;y<p.ny;y++)for(let x=0;x<p.nx;x++){const i=y*p.nx+x;expect(Math.abs(r.field[i]-r.field[y*p.nx+(p.nx-1-x)])).toBeLessThan(1e-6);expect(Math.abs(r.field[i]-r.field[(p.ny-1-y)*p.nx+x])).toBeLessThan(1e-6);}});
 it('honors a user-specified steady iteration limit and reports non-convergence',()=>{expect(()=>solveSteady({...base,edge:2},{maxIterations:100,residualTolerance:1e-10})).toThrow(/수렴하지 않았습니다/);});
 it('rejects a steady insulated model without a heat sink',()=>{expect(()=>solveSteady({...base,edge:0})).toThrow(/단열/);});
 it('raises temperature in a transient heating case',()=>{const r=solve({...base,edge:2,steps:100});expect(r.max).toBeGreaterThan(base.initial);expect(r.time).toBeCloseTo(.01,8);});
 it('concentrates heating in the configured source region',()=>{const r=solve({...base,edge:2,steps:100});const center=r.field[Math.floor(base.ny/2)*base.nx+Math.floor(base.nx/2)],corner=r.field[0];expect(center).toBeGreaterThan(corner);});
 it('rejects an unstable time step',()=>{expect(()=>solve({...base,dt:10})).toThrow(/불안정/);});
});
import {MATERIALS} from './materials';
describe('material presets',()=>{it('provides positive thermal properties for every preset',()=>{expect(MATERIALS.length).toBeGreaterThanOrEqual(5);for(const m of MATERIALS){expect(m.k).toBeGreaterThan(0);expect(m.rho).toBeGreaterThan(0);expect(m.cp).toBeGreaterThan(0);}});});

describe('result diagnostics',()=>{it('reports the hottest grid location in physical coordinates',()=>{const r=solveSteady(base);expect(r.maxX).toBeGreaterThanOrEqual(0);expect(r.maxX).toBeLessThan(base.nx);expect(r.maxY).toBeGreaterThanOrEqual(0);expect(r.maxY).toBeLessThan(base.ny);expect(r.field[r.maxY*base.nx+r.maxX]).toBe(r.max);});it('keeps the volume-weighted average within the field range',()=>{const r=solveSteady(base);expect(r.avg).toBeGreaterThanOrEqual(r.min);expect(r.avg).toBeLessThanOrEqual(r.max);});});

describe('discrete heat balance diagnostics',()=>{
 it('balances generated heat against fixed-temperature boundary heat loss',()=>{
  const r=solveSteady(base);
  expect(r.generatedHeatRate).toBeGreaterThan(0);
  expect(Math.abs(r.heatBalanceResidual)).toBeLessThan(r.generatedHeatRate*0.005);
 });
 it('balances generated heat against convective boundary heat loss',()=>{
  const r=solveSteady({...base,edge:2});
  expect(r.generatedHeatRate).toBeGreaterThan(0);
  expect(r.netBoundaryHeatRate).toBeGreaterThan(0);
  expect(Math.abs(r.heatBalanceResidual)).toBeLessThan(r.generatedHeatRate*0.005);
 });
 it('reports heat storage as the transient input-output difference',()=>{
  const r=solve({...base,edge:2,steps:100});
  expect(r.storageRate).toBeCloseTo(r.energy/r.time,8);
  expect(r.heatBalanceResidual).toBeCloseTo(r.generatedHeatRate-r.netBoundaryHeatRate-r.storageRate,8);
  expect(Math.abs(r.heatBalanceResidual)).toBeLessThan(r.generatedHeatRate*0.02);
 });

 it('shows grid-refinement consistency for a uniformly heated plate',()=>{
  const grids=[{nx:21,ny:15},{nx:41,ny:29},{nx:81,ny:57}];
  const results=grids.map(g=>solveSteady({...base,...g,sourceX:50,sourceY:50,sourceW:100,sourceH:100}));
  const coarseToMedium=Math.abs(results[1].max-results[0].max);
  const mediumToFine=Math.abs(results[2].max-results[1].max);
  const temperatureRise=results[2].max-base.ambient;
  expect(temperatureRise).toBeGreaterThan(0);
  expect(mediumToFine).toBeLessThan(temperatureRise*0.02);
  expect(Math.abs(results[2].heatBalanceResidual)).toBeLessThan(results[2].generatedHeatRate*0.005);
  expect(results.every(r=>Number.isFinite(r.max)&&Number.isFinite(r.avg))).toBe(true);
 });

});

describe('advanced heat transfer models',()=>{
 it('converges with radiative cooling and an otherwise insulated boundary',()=>{
  const r=solveSteady({...base,edge:0,radiation:true,emissivity:.85});
  expect(Number.isFinite(r.max)).toBe(true);
  expect(r.netBoundaryHeatRate).toBeGreaterThan(0);
  expect(Math.abs(r.heatBalanceResidual)).toBeLessThan(r.generatedHeatRate*.02);
 },30000);
 it('uses a second material region and contact resistance without invalid temperatures',()=>{
  const r=solveSteady({...base,edge:2,secondMaterial:true,secondK:390,secondRho:8940,secondCp:385,regionX:65,regionY:50,regionW:30,regionH:40,contactResistance:.001});
  expect(r.field.every(Number.isFinite)).toBe(true);
  expect(r.max).toBeGreaterThan(base.ambient);
 });
 it('applies temperature-dependent conductivity without numerical failure',()=>{
  const r=solveSteady({...base,edge:2,temperatureCoefficient:.001});
  expect(r.field.every(Number.isFinite)).toBe(true);
  expect(r.max).toBeGreaterThan(base.ambient);
 },30000);
 it('applies prescribed fluid advection in transient mode',()=>{
  const still=solve({...base,edge:2,steps:100});
  const moving=solve({...base,edge:2,steps:100,fluidVelocityX:.5});
  expect(moving.field.every(Number.isFinite)).toBe(true);
  const difference=Math.max(...Array.from(moving.field,(value,index)=>Math.abs(value-still.field[index])));
  expect(difference).toBeGreaterThan(1e-9);
 });
 it('rejects invalid emissivity and contact resistance',()=>{
  expect(()=>solveSteady({...base,radiation:true,emissivity:1.5})).toThrow(/방사율/);
  expect(()=>solveSteady({...base,secondMaterial:true,contactResistance:-1})).toThrow(/접촉 열저항/);
 });
});

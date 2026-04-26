import { describe, it, expect } from 'vitest';
import { spawn, tick, die, win, DEFAULT_CHARACTER_CONFIG } from './character.js';

describe('character controller', () => {
  it('spawns alive at given coordinates, facing right', () => {
    const c = spawn(100, 200);
    expect(c.x).toBe(100);
    expect(c.y).toBe(200);
    expect(c.status).toBe('alive');
    expect(c.facing).toBe('right');
    expect(c.onGround).toBe(false);
  });

  it('moves right when right input held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: false, right: true, jumpPressed: false }, 0.1);
    expect(next.x).toBeCloseTo(20);
    expect(next.facing).toBe('right');
  });

  it('moves left when left input held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: true, right: false, jumpPressed: false }, 0.1);
    expect(next.x).toBeCloseTo(-20);
    expect(next.facing).toBe('left');
  });

  it('does not move when both left and right held', () => {
    const c = { ...spawn(0, 0), onGround: true };
    const next = tick(c, { left: true, right: true, jumpPressed: false }, 0.1);
    expect(next.x).toBe(0);
  });

  it('applies gravity each tick', () => {
    const c = { ...spawn(0, 0), vy: 0, onGround: false };
    const next = tick(c, { left: false, right: false, jumpPressed: false }, 0.1);
    expect(next.vy).toBeCloseTo(120);
  });

  it('caps fall speed at maxFallSpeed', () => {
    const c = { ...spawn(0, 0), vy: 5000, onGround: false };
    const next = tick(c, { left: false, right: false, jumpPressed: false }, 0.001);
    expect(next.vy).toBe(DEFAULT_CHARACTER_CONFIG.maxFallSpeed);
  });

  it('jumps when jump pressed and on ground', () => {
    const c = { ...spawn(0, 0), onGround: true, vy: 0 };
    const next = tick(c, { left: false, right: false, jumpPressed: true }, 0.001);
    expect(next.vy).toBe(DEFAULT_CHARACTER_CONFIG.jumpVelocity);
  });

  it('cannot jump in mid-air', () => {
    const c = { ...spawn(0, 0), onGround: false, vy: 100 };
    const next = tick(c, { left: false, right: false, jumpPressed: true }, 0.001);
    expect(next.vy).not.toBe(DEFAULT_CHARACTER_CONFIG.jumpVelocity);
  });

  it('die freezes the character', () => {
    const c = { ...spawn(0, 0), vx: 100, vy: 50 };
    const dead = die(c);
    expect(dead.status).toBe('dead');
    expect(dead.vx).toBe(0);
    expect(dead.vy).toBe(0);
    const next = tick(dead, { left: true, right: false, jumpPressed: true }, 0.1);
    expect(next).toEqual(dead);
  });

  it('win freezes the character', () => {
    const c = { ...spawn(0, 0), vx: 50 };
    const won = win(c);
    expect(won.status).toBe('won');
    const next = tick(won, { left: true, right: false, jumpPressed: true }, 0.1);
    expect(next).toEqual(won);
  });
});

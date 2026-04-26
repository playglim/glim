export interface CharacterState {
  x: number;
  y: number;
  vx: number;
  vy: number;
  onGround: boolean;
  facing: 'left' | 'right';
  status: 'alive' | 'dead' | 'won';
}

export interface CharacterInput {
  left: boolean;
  right: boolean;
  jumpPressed: boolean;
}

export interface CharacterConfig {
  walkSpeed: number;
  jumpVelocity: number;
  gravity: number;
  maxFallSpeed: number;
}

export const DEFAULT_CHARACTER_CONFIG: CharacterConfig = {
  walkSpeed: 200,
  jumpVelocity: -450,
  gravity: 1200,
  maxFallSpeed: 800,
};

export function spawn(x: number, y: number): CharacterState {
  return {
    x, y, vx: 0, vy: 0,
    onGround: false,
    facing: 'right',
    status: 'alive',
  };
}

export function tick(
  state: CharacterState,
  input: CharacterInput,
  dt: number,
  config: CharacterConfig = DEFAULT_CHARACTER_CONFIG,
): CharacterState {
  if (state.status !== 'alive') return state;

  let vx = 0;
  let facing = state.facing;
  if (input.left && !input.right) {
    vx = -config.walkSpeed;
    facing = 'left';
  } else if (input.right && !input.left) {
    vx = config.walkSpeed;
    facing = 'right';
  }

  let vy = state.vy + config.gravity * dt;
  if (vy > config.maxFallSpeed) vy = config.maxFallSpeed;

  if (input.jumpPressed && state.onGround) {
    vy = config.jumpVelocity;
  }

  return {
    ...state,
    x: state.x + vx * dt,
    y: state.y + vy * dt,
    vx,
    vy,
    facing,
  };
}

export function die(state: CharacterState): CharacterState {
  return { ...state, status: 'dead', vx: 0, vy: 0 };
}

export function win(state: CharacterState): CharacterState {
  return { ...state, status: 'won', vx: 0, vy: 0 };
}

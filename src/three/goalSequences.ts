import type { HistoricalMatch, MatchGoal } from '../data/matchGoals'
import { HALF_L } from './frame'

export interface Keyframe {
  t: number
  u: number
  v: number
  y: number
}

export interface ActorPath {
  id: string
  keys: Keyframe[]
  dive?: { t0: number; t1: number; v: number }
  jump?: { t0: number; t1: number }
}

export interface Sequence {
  duration: number
  ball: Keyframe[]
  actors: ActorPath[]
  shotAt: number
  netAt: number
}

const GROUND_Y = 0.09 + 0.13
const NET_DEPTH = 1.55
const SOUTH_U = -HALF_L
const NORTH_U = HALF_L

function endSign(goal: MatchGoal): 1 | -1 {
  return goal.end === 'north' ? 1 : -1
}

function goalU(goal: MatchGoal): number {
  return goal.end === 'north' ? NORTH_U : SOUTH_U
}

function fromGoal(goal: MatchGoal, meters: number): number {
  return goalU(goal) - endSign(goal) * meters
}

function penaltyU(goal: MatchGoal): number {
  return fromGoal(goal, 11)
}

function netU(goal: MatchGoal): number {
  return goalU(goal) + endSign(goal) * NET_DEPTH
}

function six(goal: MatchGoal): number {
  return fromGoal(goal, 5.2)
}

function box(goal: MatchGoal): number {
  return fromGoal(goal, 12.5)
}

function gkIdle(goal: MatchGoal): ActorPath {
  return {
    id: 'gk',
    keys: [
      { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
      { t: 0.62, u: fromGoal(goal, 0.55), v: 0.1, y: 0 },
      { t: 0.8, u: fromGoal(goal, 0.35), v: 2.35, y: 0 },
      { t: 1, u: fromGoal(goal, 0.4), v: 2.45, y: 0 },
    ],
    dive: { t0: 0.64, t1: 0.8, v: 2.4 },
  }
}

function defenders(goal: MatchGoal, shift = 0): ActorPath[] {
  return [
    {
      id: 'def-a',
      keys: [
        { t: 0, u: fromGoal(goal, 14.2 + shift), v: -3.4, y: 0 },
        { t: 0.55, u: fromGoal(goal, 11.4), v: -1.2, y: 0 },
        { t: 1, u: fromGoal(goal, 9.6), v: -0.4, y: 0 },
      ],
    },
    {
      id: 'def-b',
      keys: [
        { t: 0, u: fromGoal(goal, 18.5), v: 8.4, y: 0 },
        { t: 1, u: fromGoal(goal, 13.2), v: 5.6, y: 0 },
      ],
    },
  ]
}

function sequence2026(goal: MatchGoal): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  const pen = penaltyU(goal)

  if (goal.index === 1) {
    return {
      duration: 6.4,
      shotAt: 0.62,
      netAt: 0.8,
      ball: [
        { t: 0, u: fromGoal(goal, 28), v: -7.4, y: GROUND_Y },
        { t: 0.22, u: fromGoal(goal, 26.2), v: -6.6, y: GROUND_Y },
        { t: 0.4, u: fromGoal(goal, 16.4), v: 1.6, y: 0.55 },
        { t: 0.52, u: box(goal), v: 2.4, y: GROUND_Y },
        { t: 0.62, u: fromGoal(goal, 10.4), v: 1.8, y: GROUND_Y },
        { t: 0.72, u: fromGoal(goal, 3.4), v: 0.6, y: 1.35 },
        { t: 0.8, u: net, v: -1.15, y: 0.92 },
        { t: 1, u: net + dir * 0.08, v: -1.05, y: 0.28 },
      ],
      actors: [
        {
          id: 'assist',
          keys: [
            { t: 0, u: fromGoal(goal, 28.4), v: -7.6, y: 0 },
            { t: 0.22, u: fromGoal(goal, 26.4), v: -6.8, y: 0 },
            { t: 0.4, u: fromGoal(goal, 25.2), v: -6.2, y: 0 },
            { t: 1, u: fromGoal(goal, 24.4), v: -5.4, y: 0 },
          ],
        },
        {
          id: 'scorer',
          keys: [
            { t: 0, u: fromGoal(goal, 22), v: 6.2, y: 0 },
            { t: 0.28, u: fromGoal(goal, 16.8), v: 3.4, y: 0 },
            { t: 0.5, u: box(goal), v: 2.5, y: 0 },
            { t: 0.62, u: fromGoal(goal, 10.6), v: 1.9, y: 0 },
            { t: 0.78, u: six(goal), v: 0.8, y: 0 },
            { t: 1, u: fromGoal(goal, 6.4), v: 0.2, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
            { t: 0.62, u: fromGoal(goal, 0.55), v: 0.1, y: 0 },
            { t: 0.8, u: fromGoal(goal, 0.35), v: 2.35, y: 0 },
            { t: 1, u: fromGoal(goal, 0.4), v: 2.45, y: 0 },
          ],
          dive: { t0: 0.64, t1: 0.8, v: 2.4 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 14.2), v: -3.4, y: 0 },
            { t: 0.55, u: fromGoal(goal, 11.4), v: -1.2, y: 0 },
            { t: 1, u: fromGoal(goal, 9.6), v: -0.4, y: 0 },
          ],
        },
        {
          id: 'def-b',
          keys: [
            { t: 0, u: fromGoal(goal, 18.5), v: 8.4, y: 0 },
            { t: 1, u: fromGoal(goal, 13.2), v: 5.6, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 2) {
    return {
      duration: 6.1,
      shotAt: 0.58,
      netAt: 0.76,
      ball: [
        { t: 0, u: pen - dir * 0.15, v: 0.05, y: GROUND_Y },
        { t: 0.5, u: pen, v: 0, y: GROUND_Y },
        { t: 0.58, u: pen + dir * 0.2, v: 0, y: GROUND_Y },
        { t: 0.68, u: fromGoal(goal, 4.2), v: -1.55, y: 1.15 },
        { t: 0.76, u: net, v: -2.35, y: 0.78 },
        { t: 1, u: net + dir * 0.05, v: -2.2, y: 0.26 },
      ],
      actors: [
        {
          id: 'scorer',
          keys: [
            { t: 0, u: pen - dir * 4.4, v: 0.35, y: 0 },
            { t: 0.42, u: pen - dir * 1.3, v: 0.12, y: 0 },
            { t: 0.58, u: pen - dir * 0.35, v: 0.05, y: 0 },
            { t: 0.78, u: pen + dir * 1.6, v: -0.4, y: 0 },
            { t: 1, u: fromGoal(goal, 8.2), v: -1.1, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.65), v: 0, y: 0 },
            { t: 0.58, u: fromGoal(goal, 0.5), v: 0, y: 0 },
            { t: 0.76, u: fromGoal(goal, 0.3), v: 2.45, y: 0 },
            { t: 1, u: fromGoal(goal, 0.35), v: 2.55, y: 0 },
          ],
          dive: { t0: 0.6, t1: 0.76, v: 2.5 },
        },
        {
          id: 'support',
          keys: [
            { t: 0, u: fromGoal(goal, 18.4), v: -8.2, y: 0 },
            { t: 1, u: fromGoal(goal, 16.8), v: -7.4, y: 0 },
          ],
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 16.6), v: 7.8, y: 0 },
            { t: 1, u: fromGoal(goal, 15.4), v: 7.1, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 3) {
    return {
      duration: 6.5,
      shotAt: 0.64,
      netAt: 0.81,
      ball: [
        { t: 0, u: fromGoal(goal, 18.5), v: 24.5, y: GROUND_Y },
        { t: 0.24, u: fromGoal(goal, 14.2), v: 26.2, y: GROUND_Y },
        { t: 0.46, u: fromGoal(goal, 8.4), v: 12.4, y: 2.15 },
        { t: 0.58, u: six(goal), v: 1.4, y: 1.55 },
        { t: 0.64, u: fromGoal(goal, 6.1), v: 0.6, y: 0.85 },
        { t: 0.74, u: fromGoal(goal, 2.2), v: -0.4, y: 1.22 },
        { t: 0.81, u: net, v: 1.05, y: 0.88 },
        { t: 1, u: net + dir * 0.06, v: 0.95, y: 0.27 },
      ],
      actors: [
        {
          id: 'assist',
          keys: [
            { t: 0, u: fromGoal(goal, 20.4), v: 23.8, y: 0 },
            { t: 0.24, u: fromGoal(goal, 14.6), v: 26.4, y: 0 },
            { t: 0.4, u: fromGoal(goal, 12.8), v: 27.1, y: 0 },
            { t: 1, u: fromGoal(goal, 11.5), v: 25.4, y: 0 },
          ],
        },
        {
          id: 'scorer',
          keys: [
            { t: 0, u: fromGoal(goal, 16.8), v: -2.4, y: 0 },
            { t: 0.36, u: fromGoal(goal, 10.2), v: 0.4, y: 0 },
            { t: 0.58, u: six(goal), v: 1.2, y: 0 },
            { t: 0.7, u: fromGoal(goal, 5.4), v: 0.5, y: 0 },
            { t: 1, u: fromGoal(goal, 6.8), v: 0.2, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0.2, y: 0 },
            { t: 0.64, u: fromGoal(goal, 0.5), v: 0.4, y: 0 },
            { t: 0.81, u: fromGoal(goal, 0.32), v: -2.3, y: 0 },
            { t: 1, u: fromGoal(goal, 0.38), v: -2.4, y: 0 },
          ],
          dive: { t0: 0.66, t1: 0.81, v: -2.35 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 9.4), v: 3.6, y: 0 },
            { t: 0.6, u: fromGoal(goal, 7.2), v: 2.1, y: 0 },
            { t: 1, u: fromGoal(goal, 6.4), v: 1.6, y: 0 },
          ],
        },
      ],
    }
  }

  if (goal.index === 4) {
    return {
      duration: 6.6,
      shotAt: 0.66,
      netAt: 0.82,
      ball: [
        { t: 0, u: fromGoal(goal, 26.5), v: -9.2, y: GROUND_Y },
        { t: 0.22, u: fromGoal(goal, 24.8), v: -8.4, y: GROUND_Y },
        { t: 0.4, u: fromGoal(goal, 17.2), v: 1.4, y: 0.48 },
        { t: 0.52, u: fromGoal(goal, 16.6), v: 2.8, y: GROUND_Y },
        { t: 0.6, u: fromGoal(goal, 15.8), v: 1.1, y: GROUND_Y },
        { t: 0.66, u: fromGoal(goal, 15.2), v: 2.2, y: GROUND_Y },
        { t: 0.75, u: fromGoal(goal, 5.4), v: 0.4, y: 1.55 },
        { t: 0.82, u: net, v: -1.35, y: 1.05 },
        { t: 1, u: net + dir * 0.05, v: -1.2, y: 0.28 },
      ],
      actors: [
        {
          id: 'assist',
          keys: [
            { t: 0, u: fromGoal(goal, 27), v: -9.4, y: 0 },
            { t: 0.22, u: fromGoal(goal, 25), v: -8.6, y: 0 },
            { t: 0.42, u: fromGoal(goal, 23.6), v: -7.5, y: 0 },
            { t: 1, u: fromGoal(goal, 21.8), v: -6.2, y: 0 },
          ],
        },
        {
          id: 'scorer',
          keys: [
            { t: 0, u: fromGoal(goal, 21.4), v: 5.6, y: 0 },
            { t: 0.34, u: fromGoal(goal, 17.4), v: 3.2, y: 0 },
            { t: 0.52, u: fromGoal(goal, 16.5), v: 2.9, y: 0 },
            { t: 0.6, u: fromGoal(goal, 15.7), v: 1.0, y: 0 },
            { t: 0.66, u: fromGoal(goal, 15.1), v: 2.3, y: 0 },
            { t: 0.84, u: fromGoal(goal, 12.4), v: 1.4, y: 0 },
            { t: 1, u: fromGoal(goal, 11.2), v: 0.6, y: 0 },
          ],
        },
        {
          id: 'gk',
          keys: [
            { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
            { t: 0.66, u: fromGoal(goal, 0.5), v: 0.15, y: 0 },
            { t: 0.82, u: fromGoal(goal, 0.3), v: 2.4, y: 0 },
            { t: 1, u: fromGoal(goal, 0.36), v: 2.5, y: 0 },
          ],
          dive: { t0: 0.68, t1: 0.82, v: 2.45 },
        },
        {
          id: 'def-a',
          keys: [
            { t: 0, u: fromGoal(goal, 13.8), v: -2.8, y: 0 },
            { t: 0.62, u: fromGoal(goal, 14.6), v: 0.4, y: 0 },
            { t: 1, u: fromGoal(goal, 12.8), v: 0.8, y: 0 },
          ],
        },
      ],
    }
  }

  return {
    duration: 6.3,
    shotAt: 0.63,
    netAt: 0.8,
    ball: [
      { t: 0, u: fromGoal(goal, 22.4), v: 13.6, y: GROUND_Y },
      { t: 0.22, u: fromGoal(goal, 20.6), v: 14.4, y: GROUND_Y },
      { t: 0.4, u: fromGoal(goal, 12.2), v: 3.4, y: 0.5 },
      { t: 0.54, u: fromGoal(goal, 9.4), v: -1.6, y: GROUND_Y },
      { t: 0.63, u: fromGoal(goal, 8.6), v: -2.1, y: GROUND_Y },
      { t: 0.73, u: fromGoal(goal, 2.8), v: -1.4, y: 1.18 },
      { t: 0.8, u: net, v: 1.55, y: 0.84 },
      { t: 1, u: net + dir * 0.05, v: 1.4, y: 0.26 },
    ],
    actors: [
      {
        id: 'assist',
        keys: [
          { t: 0, u: fromGoal(goal, 22.8), v: 13.8, y: 0 },
          { t: 0.22, u: fromGoal(goal, 20.8), v: 14.6, y: 0 },
          { t: 0.42, u: fromGoal(goal, 19.2), v: 13.4, y: 0 },
          { t: 1, u: fromGoal(goal, 17.6), v: 12.2, y: 0 },
        ],
      },
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 18.4), v: -4.8, y: 0 },
          { t: 0.32, u: fromGoal(goal, 13.2), v: -2.6, y: 0 },
          { t: 0.54, u: fromGoal(goal, 9.5), v: -1.7, y: 0 },
          { t: 0.63, u: fromGoal(goal, 8.7), v: -2.2, y: 0 },
          { t: 0.82, u: six(goal), v: -1.1, y: 0 },
          { t: 1, u: fromGoal(goal, 6.2), v: -0.4, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.63, u: fromGoal(goal, 0.5), v: -0.2, y: 0 },
          { t: 0.8, u: fromGoal(goal, 0.32), v: -2.35, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: -2.45, y: 0 },
        ],
        dive: { t0: 0.65, t1: 0.8, v: -2.4 },
      },
      {
        id: 'def-a',
        keys: [
          { t: 0, u: fromGoal(goal, 11.6), v: 2.8, y: 0 },
          { t: 1, u: fromGoal(goal, 8.8), v: 1.2, y: 0 },
        ],
      },
    ],
  }
}

function penaltySequence(goal: MatchGoal, side: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  const pen = penaltyU(goal)
  return {
    duration: 6.1,
    shotAt: 0.58,
    netAt: 0.76,
    ball: [
      { t: 0, u: pen - dir * 0.15, v: 0.05, y: GROUND_Y },
      { t: 0.5, u: pen, v: 0, y: GROUND_Y },
      { t: 0.58, u: pen + dir * 0.2, v: 0, y: GROUND_Y },
      { t: 0.68, u: fromGoal(goal, 4.2), v: side * 1.55, y: 1.15 },
      { t: 0.76, u: net, v: side * 2.35, y: 0.78 },
      { t: 1, u: net + dir * 0.05, v: side * 2.2, y: 0.26 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: pen - dir * 4.4, v: 0.35, y: 0 },
          { t: 0.42, u: pen - dir * 1.3, v: 0.12, y: 0 },
          { t: 0.58, u: pen - dir * 0.35, v: 0.05, y: 0 },
          { t: 0.78, u: pen + dir * 1.6, v: side * 0.4, y: 0 },
          { t: 1, u: fromGoal(goal, 8.2), v: side * 1.1, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.65), v: 0, y: 0 },
          { t: 0.58, u: fromGoal(goal, 0.5), v: 0, y: 0 },
          { t: 0.76, u: fromGoal(goal, 0.3), v: -side * 2.45, y: 0 },
          { t: 1, u: fromGoal(goal, 0.35), v: -side * 2.55, y: 0 },
        ],
        dive: { t0: 0.6, t1: 0.76, v: -side * 2.5 },
      },
      {
        id: 'def-a',
        keys: [
          { t: 0, u: fromGoal(goal, 16.6), v: 7.8, y: 0 },
          { t: 1, u: fromGoal(goal, 15.4), v: 7.1, y: 0 },
        ],
      },
    ],
  }
}

function throughSequence(goal: MatchGoal, lane: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.4,
    shotAt: 0.64,
    netAt: 0.81,
    ball: [
      { t: 0, u: fromGoal(goal, 32), v: lane * 6.2, y: GROUND_Y },
      { t: 0.22, u: fromGoal(goal, 30.4), v: lane * 5.4, y: GROUND_Y },
      { t: 0.42, u: fromGoal(goal, 18.6), v: lane * 2.2, y: 0.42 },
      { t: 0.56, u: fromGoal(goal, 12.4), v: lane * 1.1, y: GROUND_Y },
      { t: 0.64, u: fromGoal(goal, 10.8), v: lane * 0.8, y: GROUND_Y },
      { t: 0.74, u: fromGoal(goal, 3.6), v: lane * -0.4, y: 1.22 },
      { t: 0.81, u: net, v: lane * -1.45, y: 0.86 },
      { t: 1, u: net + dir * 0.06, v: lane * -1.3, y: 0.27 },
    ],
    actors: [
      {
        id: 'assist',
        keys: [
          { t: 0, u: fromGoal(goal, 32.4), v: lane * 6.4, y: 0 },
          { t: 0.22, u: fromGoal(goal, 30.6), v: lane * 5.6, y: 0 },
          { t: 0.4, u: fromGoal(goal, 28.8), v: lane * 4.8, y: 0 },
          { t: 1, u: fromGoal(goal, 26.4), v: lane * 3.6, y: 0 },
        ],
      },
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 24.2), v: lane * -3.8, y: 0 },
          { t: 0.3, u: fromGoal(goal, 16.8), v: lane * -1.4, y: 0 },
          { t: 0.56, u: fromGoal(goal, 12.2), v: lane * 1.0, y: 0 },
          { t: 0.64, u: fromGoal(goal, 10.6), v: lane * 0.7, y: 0 },
          { t: 0.82, u: six(goal), v: lane * -0.2, y: 0 },
          { t: 1, u: fromGoal(goal, 6.4), v: 0.1, y: 0 },
        ],
      },
      {
        ...gkIdle(goal),
        dive: { t0: 0.66, t1: 0.81, v: lane * 2.35 },
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.64, u: fromGoal(goal, 0.5), v: 0.1, y: 0 },
          { t: 0.81, u: fromGoal(goal, 0.32), v: lane * 2.3, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: lane * 2.4, y: 0 },
        ],
      },
      ...defenders(goal, 1.2),
    ],
  }
}

function crossSequence(goal: MatchGoal, wing: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.5,
    shotAt: 0.64,
    netAt: 0.81,
    ball: [
      { t: 0, u: fromGoal(goal, 18.5), v: wing * 24.5, y: GROUND_Y },
      { t: 0.24, u: fromGoal(goal, 14.2), v: wing * 26.2, y: GROUND_Y },
      { t: 0.46, u: fromGoal(goal, 8.4), v: wing * 12.4, y: 2.15 },
      { t: 0.58, u: six(goal), v: wing * 1.4, y: 1.55 },
      { t: 0.64, u: fromGoal(goal, 6.1), v: wing * 0.6, y: 0.85 },
      { t: 0.74, u: fromGoal(goal, 2.2), v: wing * -0.4, y: 1.22 },
      { t: 0.81, u: net, v: wing * 1.05, y: 0.88 },
      { t: 1, u: net + dir * 0.06, v: wing * 0.95, y: 0.27 },
    ],
    actors: [
      {
        id: 'assist',
        keys: [
          { t: 0, u: fromGoal(goal, 20.4), v: wing * 23.8, y: 0 },
          { t: 0.24, u: fromGoal(goal, 14.6), v: wing * 26.4, y: 0 },
          { t: 0.4, u: fromGoal(goal, 12.8), v: wing * 27.1, y: 0 },
          { t: 1, u: fromGoal(goal, 11.5), v: wing * 25.4, y: 0 },
        ],
      },
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 16.8), v: wing * -2.4, y: 0 },
          { t: 0.36, u: fromGoal(goal, 10.2), v: wing * 0.4, y: 0 },
          { t: 0.58, u: six(goal), v: wing * 1.2, y: 0 },
          { t: 0.7, u: fromGoal(goal, 5.4), v: wing * 0.5, y: 0 },
          { t: 1, u: fromGoal(goal, 6.8), v: 0.2, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0.2, y: 0 },
          { t: 0.64, u: fromGoal(goal, 0.5), v: 0.4, y: 0 },
          { t: 0.81, u: fromGoal(goal, 0.32), v: wing * -2.3, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: wing * -2.4, y: 0 },
        ],
        dive: { t0: 0.66, t1: 0.81, v: wing * -2.35 },
      },
      {
        id: 'def-a',
        keys: [
          { t: 0, u: fromGoal(goal, 9.4), v: wing * 3.6, y: 0 },
          { t: 0.6, u: fromGoal(goal, 7.2), v: wing * 2.1, y: 0 },
          { t: 1, u: fromGoal(goal, 6.4), v: wing * 1.6, y: 0 },
        ],
      },
    ],
  }
}

function headerSequence(goal: MatchGoal): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.6,
    shotAt: 0.62,
    netAt: 0.8,
    ball: [
      { t: 0, u: fromGoal(goal, 22.4), v: -22.8, y: GROUND_Y },
      { t: 0.22, u: fromGoal(goal, 16.8), v: -25.4, y: GROUND_Y },
      { t: 0.42, u: fromGoal(goal, 9.6), v: -12.2, y: 2.45 },
      { t: 0.56, u: six(goal), v: -1.6, y: 2.05 },
      { t: 0.62, u: fromGoal(goal, 5.4), v: -0.4, y: 1.85 },
      { t: 0.72, u: fromGoal(goal, 2.1), v: 0.6, y: 1.55 },
      { t: 0.8, u: net, v: 1.15, y: 1.22 },
      { t: 1, u: net + dir * 0.05, v: 1.05, y: 0.28 },
    ],
    actors: [
      {
        id: 'assist',
        keys: [
          { t: 0, u: fromGoal(goal, 22.8), v: -22.4, y: 0 },
          { t: 0.22, u: fromGoal(goal, 17.2), v: -25.6, y: 0 },
          { t: 0.4, u: fromGoal(goal, 14.6), v: -26.2, y: 0 },
          { t: 1, u: fromGoal(goal, 13.2), v: -24.4, y: 0 },
        ],
      },
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 14.8), v: 3.6, y: 0 },
          { t: 0.34, u: fromGoal(goal, 9.4), v: 0.8, y: 0 },
          { t: 0.56, u: six(goal), v: -1.2, y: 0 },
          { t: 0.62, u: fromGoal(goal, 5.5), v: -0.3, y: 0 },
          { t: 0.82, u: fromGoal(goal, 4.6), v: 0.4, y: 0 },
          { t: 1, u: fromGoal(goal, 6.2), v: 0.6, y: 0 },
        ],
        jump: { t0: 0.52, t1: 0.7 },
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.62, u: fromGoal(goal, 0.5), v: -0.2, y: 0 },
          { t: 0.8, u: fromGoal(goal, 0.32), v: -2.25, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: -2.35, y: 0 },
        ],
        dive: { t0: 0.64, t1: 0.8, v: -2.3 },
      },
      {
        id: 'def-a',
        keys: [
          { t: 0, u: fromGoal(goal, 8.8), v: 2.4, y: 0 },
          { t: 0.58, u: fromGoal(goal, 6.6), v: 0.6, y: 0 },
          { t: 1, u: fromGoal(goal, 5.8), v: 0.2, y: 0 },
        ],
      },
    ],
  }
}

function edgeSequence(goal: MatchGoal, side: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.2,
    shotAt: 0.6,
    netAt: 0.78,
    ball: [
      { t: 0, u: fromGoal(goal, 24.6), v: side * 4.8, y: GROUND_Y },
      { t: 0.28, u: fromGoal(goal, 20.2), v: side * 2.6, y: GROUND_Y },
      { t: 0.48, u: fromGoal(goal, 17.4), v: side * 1.2, y: GROUND_Y },
      { t: 0.6, u: fromGoal(goal, 16.6), v: side * 0.8, y: GROUND_Y },
      { t: 0.7, u: fromGoal(goal, 6.4), v: side * -0.4, y: 1.42 },
      { t: 0.78, u: net, v: side * -1.65, y: 0.94 },
      { t: 1, u: net + dir * 0.05, v: side * -1.5, y: 0.27 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 25.2), v: side * 5.2, y: 0 },
          { t: 0.3, u: fromGoal(goal, 20.4), v: side * 2.8, y: 0 },
          { t: 0.5, u: fromGoal(goal, 17.6), v: side * 1.3, y: 0 },
          { t: 0.6, u: fromGoal(goal, 16.5), v: side * 0.7, y: 0 },
          { t: 0.82, u: fromGoal(goal, 13.8), v: side * 0.2, y: 0 },
          { t: 1, u: fromGoal(goal, 12.4), v: 0, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.6, u: fromGoal(goal, 0.5), v: 0.1, y: 0 },
          { t: 0.78, u: fromGoal(goal, 0.3), v: side * 2.4, y: 0 },
          { t: 1, u: fromGoal(goal, 0.36), v: side * 2.5, y: 0 },
        ],
        dive: { t0: 0.62, t1: 0.78, v: side * 2.45 },
      },
      ...defenders(goal),
    ],
  }
}

function rightSequence(goal: MatchGoal): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.5,
    shotAt: 0.65,
    netAt: 0.82,
    ball: [
      { t: 0, u: fromGoal(goal, 26.8), v: 16.4, y: GROUND_Y },
      { t: 0.24, u: fromGoal(goal, 22.2), v: 18.6, y: GROUND_Y },
      { t: 0.42, u: fromGoal(goal, 14.8), v: 12.2, y: 0.38 },
      { t: 0.56, u: fromGoal(goal, 10.4), v: 6.4, y: GROUND_Y },
      { t: 0.65, u: fromGoal(goal, 8.8), v: 4.6, y: GROUND_Y },
      { t: 0.74, u: fromGoal(goal, 3.2), v: 1.8, y: 1.18 },
      { t: 0.82, u: net, v: -1.25, y: 0.9 },
      { t: 1, u: net + dir * 0.05, v: -1.1, y: 0.26 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 24.6), v: 14.8, y: 0 },
          { t: 0.28, u: fromGoal(goal, 18.4), v: 16.2, y: 0 },
          { t: 0.48, u: fromGoal(goal, 12.6), v: 9.4, y: 0 },
          { t: 0.65, u: fromGoal(goal, 8.9), v: 4.7, y: 0 },
          { t: 0.84, u: six(goal), v: 1.6, y: 0 },
          { t: 1, u: fromGoal(goal, 6.1), v: 0.4, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0.4, y: 0 },
          { t: 0.65, u: fromGoal(goal, 0.5), v: 0.6, y: 0 },
          { t: 0.82, u: fromGoal(goal, 0.3), v: 2.35, y: 0 },
          { t: 1, u: fromGoal(goal, 0.36), v: 2.45, y: 0 },
        ],
        dive: { t0: 0.67, t1: 0.82, v: 2.4 },
      },
      ...defenders(goal, -0.6),
    ],
  }
}

function leftCurlerSequence(goal: MatchGoal): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.4,
    shotAt: 0.62,
    netAt: 0.8,
    ball: [
      { t: 0, u: fromGoal(goal, 23.8), v: -11.4, y: GROUND_Y },
      { t: 0.24, u: fromGoal(goal, 20.2), v: -8.6, y: GROUND_Y },
      { t: 0.44, u: fromGoal(goal, 16.4), v: -5.2, y: GROUND_Y },
      { t: 0.62, u: fromGoal(goal, 15.2), v: -4.4, y: GROUND_Y },
      { t: 0.72, u: fromGoal(goal, 7.2), v: -1.2, y: 1.48 },
      { t: 0.8, u: net, v: 1.85, y: 1.12 },
      { t: 1, u: net + dir * 0.05, v: 1.7, y: 0.27 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 24.2), v: -11.8, y: 0 },
          { t: 0.28, u: fromGoal(goal, 20.4), v: -8.8, y: 0 },
          { t: 0.48, u: fromGoal(goal, 16.6), v: -5.4, y: 0 },
          { t: 0.62, u: fromGoal(goal, 15.1), v: -4.3, y: 0 },
          { t: 0.84, u: fromGoal(goal, 12.6), v: -2.4, y: 0 },
          { t: 1, u: fromGoal(goal, 11.2), v: -1.2, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: -0.2, y: 0 },
          { t: 0.62, u: fromGoal(goal, 0.5), v: -0.4, y: 0 },
          { t: 0.8, u: fromGoal(goal, 0.3), v: -2.4, y: 0 },
          { t: 1, u: fromGoal(goal, 0.36), v: -2.5, y: 0 },
        ],
        dive: { t0: 0.64, t1: 0.8, v: -2.45 },
      },
      ...defenders(goal, 0.8),
    ],
  }
}

function classicSequence(goal: MatchGoal, variant: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  const side = variant % 2 === 0 ? 1 : -1
  const range = 18.5 + (variant % 3) * 1.6
  return {
    duration: 6.3,
    shotAt: 0.61,
    netAt: 0.79,
    ball: [
      { t: 0, u: fromGoal(goal, range + 8), v: side * (6.4 + variant), y: GROUND_Y },
      { t: 0.26, u: fromGoal(goal, range + 3.2), v: side * (3.8 + variant * 0.3), y: GROUND_Y },
      { t: 0.46, u: fromGoal(goal, range), v: side * 1.6, y: GROUND_Y },
      { t: 0.61, u: fromGoal(goal, range - 0.8), v: side * 1.1, y: GROUND_Y },
      { t: 0.71, u: fromGoal(goal, 6.2), v: side * -0.2, y: 1.38 + variant * 0.08 },
      { t: 0.79, u: net, v: side * -1.55, y: 0.9 },
      { t: 1, u: net + dir * 0.05, v: side * -1.4, y: 0.26 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, range + 8.4), v: side * (6.8 + variant), y: 0 },
          { t: 0.28, u: fromGoal(goal, range + 3.4), v: side * (4.0 + variant * 0.3), y: 0 },
          { t: 0.5, u: fromGoal(goal, range + 0.2), v: side * 1.7, y: 0 },
          { t: 0.61, u: fromGoal(goal, range - 0.6), v: side * 1.0, y: 0 },
          { t: 0.84, u: fromGoal(goal, range - 3.4), v: side * 0.3, y: 0 },
          { t: 1, u: fromGoal(goal, range - 4.6), v: 0, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.61, u: fromGoal(goal, 0.5), v: side * 0.15, y: 0 },
          { t: 0.79, u: fromGoal(goal, 0.3), v: side * 2.35, y: 0 },
          { t: 1, u: fromGoal(goal, 0.36), v: side * 2.45, y: 0 },
        ],
        dive: { t0: 0.63, t1: 0.79, v: side * 2.4 },
      },
      ...defenders(goal, variant * 0.4),
    ],
  }
}

function boxSequence(goal: MatchGoal, side: number): Sequence {
  const dir = endSign(goal)
  const net = netU(goal)
  return {
    duration: 6.3,
    shotAt: 0.63,
    netAt: 0.8,
    ball: [
      { t: 0, u: fromGoal(goal, 20.4), v: side * 8.6, y: GROUND_Y },
      { t: 0.24, u: fromGoal(goal, 16.2), v: side * 5.4, y: GROUND_Y },
      { t: 0.44, u: fromGoal(goal, 11.6), v: side * 2.2, y: 0.36 },
      { t: 0.56, u: fromGoal(goal, 8.4), v: side * 0.8, y: GROUND_Y },
      { t: 0.63, u: fromGoal(goal, 7.2), v: side * 0.4, y: GROUND_Y },
      { t: 0.73, u: fromGoal(goal, 2.6), v: side * -0.6, y: 1.16 },
      { t: 0.8, u: net, v: side * -1.35, y: 0.86 },
      { t: 1, u: net + dir * 0.05, v: side * -1.2, y: 0.26 },
    ],
    actors: [
      {
        id: 'scorer',
        keys: [
          { t: 0, u: fromGoal(goal, 18.6), v: side * 6.4, y: 0 },
          { t: 0.3, u: fromGoal(goal, 13.2), v: side * 3.2, y: 0 },
          { t: 0.52, u: fromGoal(goal, 8.6), v: side * 1.0, y: 0 },
          { t: 0.63, u: fromGoal(goal, 7.3), v: side * 0.5, y: 0 },
          { t: 0.82, u: six(goal), v: side * -0.2, y: 0 },
          { t: 1, u: fromGoal(goal, 6.0), v: 0.1, y: 0 },
        ],
      },
      {
        id: 'gk',
        keys: [
          { t: 0, u: fromGoal(goal, 0.7), v: 0, y: 0 },
          { t: 0.63, u: fromGoal(goal, 0.5), v: 0.1, y: 0 },
          { t: 0.8, u: fromGoal(goal, 0.32), v: side * 2.3, y: 0 },
          { t: 1, u: fromGoal(goal, 0.38), v: side * 2.4, y: 0 },
        ],
        dive: { t0: 0.65, t1: 0.8, v: side * 2.35 },
      },
      ...defenders(goal),
    ],
  }
}

function powerSequence(goal: MatchGoal): Sequence {
  return classicSequence(goal, 1)
}

export function sequenceFor(match: HistoricalMatch, goal: MatchGoal): Sequence {
  if (match.id === 'sc-2026-cienciano') return sequence2026(goal)
  const side = goal.index % 2 === 0 ? 1 : -1
  switch (goal.finish) {
    case 'penalty':
      return penaltySequence(goal, side)
    case 'through':
      return throughSequence(goal, side)
    case 'cross':
      return crossSequence(goal, goal.assist ? 1 : side)
    case 'header':
      return headerSequence(goal)
    case 'edge':
      return edgeSequence(goal, side)
    case 'right':
      return rightSequence(goal)
    case 'left-curler':
      return leftCurlerSequence(goal)
    case 'classic':
      return classicSequence(goal, goal.index)
    case 'power':
      return powerSequence(goal)
    default:
      return boxSequence(goal, side)
  }
}

export function actorLabel(goal: MatchGoal, actorId: string): string | undefined {
  if (actorId === 'scorer') return goal.shortScorer
  if (actorId === 'assist' && goal.assist) {
    const parts = goal.assist.replace(/"/g, '').trim().split(/\s+/)
    return parts[parts.length - 1]
  }
  if (actorId === 'gk') return 'Arquero'
  return undefined
}

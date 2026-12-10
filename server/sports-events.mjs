// Provider adapters must supply confirmed, field-relative coordinates. The
// event store uses provider order and revisions independently of receipt time.
const coordinate = (value) => Number.isFinite(value) && value >= 0 && value <= 100;
const validSide = (side) => side === 'away' || side === 'home';
const validEvent = (event) => event && typeof event.id === 'string' && event.id.length > 0 &&
  Number.isSafeInteger(event.sequence) && event.sequence >= 0 &&
  Number.isSafeInteger(event.revision) && event.revision >= 0;
const footballCelebrations = new Set(['touchdown', 'field-goal', 'turnover']);

export function normalizeFootballPosition(position) {
  if (!position || !validSide(position.possession) || !coordinate(position.yard) ||
    (position.direction !== 1 && position.direction !== -1) ||
    !Number.isInteger(position.down) || position.down < 1 || position.down > 4 ||
    !coordinate(position.distance) || typeof position.goalToGo !== 'boolean') return undefined;

  const { possession, yard, direction, down, distance, goalToGo, drive } = position;
  return {
    possession, yard, direction, down, distance, goalToGo,
    ...(Array.isArray(drive) && drive.length > 0 && drive.every(coordinate) ? { drive: drive.slice(-40) } : {}),
  };
}

export function normalizeConfirmedShot(id, shot) {
  if (!shot || !coordinate(shot.x) || !coordinate(shot.y) || !validSide(shot.side) ||
    typeof shot.made !== 'boolean' || ![1, 2, 3].includes(shot.points)) return undefined;
  const { x, y, side, made, points, playerId, playerName } = shot;
  return {
    id, x, y, side, made, points,
    ...(typeof playerId === 'string' && playerId.trim() ? { playerId: playerId.trim() } : {}),
    ...(typeof playerName === 'string' && playerName.trim() ? { playerName: playerName.trim() } : {}),
  };
}

function createEventStore(normalize) {
  const events = new Map();
  return (incoming) => {
    const accepted = new Set();
    let correction = false;
    for (const raw of incoming) {
      if (!validEvent(raw)) continue;
      const previous = events.get(raw.id);
      if (previous && raw.revision <= previous.revision) continue;
      const event = normalize(raw);
      const corrected = Boolean(previous || raw.correction === true || raw.voided === true);
      events.set(raw.id, { ...event, id: raw.id, sequence: raw.sequence, revision: raw.revision, voided: raw.voided === true });
      accepted.add(raw.id);
      correction ||= corrected;
    }
    const ordered = [...events.values()]
      .filter(({ voided }) => !voided)
      .sort((a, b) => a.sequence - b.sequence || a.id.localeCompare(b.id));
    return { ordered, accepted, correction };
  };
}

export function createFootballEvents() {
  const ingest = createEventStore((raw) => ({
    driveId: typeof raw.driveId === 'string' ? raw.driveId : undefined,
    football: normalizeFootballPosition(raw.position),
    play: typeof raw.play === 'string' && raw.play.trim() ? raw.play.trim().slice(0, 200) : undefined,
    event: footballCelebrations.has(raw.event) ? raw.event : undefined,
  }));

  let latestSequence = -1;

  function apply(incoming, includeIntermediate) {
    const { ordered, accepted, correction } = ingest(incoming);
    const lastIndex = ordered.length - 1;
    const previousSequence = latestSequence;
    latestSequence = Math.max(latestSequence, ordered[lastIndex]?.sequence ?? -1);
    const final = snapshotAt(lastIndex);
    if (!includeIntermediate) return final;

    // Only newly confirmed situations are queued. The event store has already applied revisions.
    const intermediate = ordered.flatMap((play, index) =>
      index < lastIndex && play.sequence > previousSequence && accepted.has(play.id) && play.football
        ? [snapshotAt(index)] : []);
    return [...intermediate, final];

    function snapshotAt(index) {
      const latest = ordered[index];
      const position = latest?.football;
      const drive = position && latest.driveId && !position.drive ? ordered.slice(0, index + 1)
        .filter(({ driveId, football }) => driveId === latest.driveId &&
          football?.possession === position.possession && football.direction === position.direction)
        .flatMap(({ football }) => football.drive ?? [football.yard])
        .filter((yard, index, yards) => index === 0 || yard !== yards[index - 1])
        .slice(-40) : position?.drive;
      return {
        ...(position ? { football: { ...position, ...(drive ? { drive } : {}) } } : {}),
        ...(latest?.play ? { play: latest.play } : {}),
        ...(latest?.event && accepted.has(latest.id) && !correction ? { event: latest.event } : {}),
        ...(correction ? { correction: true } : {}),
      };
    }
  }

  return Object.assign((incoming) => apply(incoming, false), {
    batch: (incoming) => apply(incoming, true),
  });
}

export function createShotEvents() {
  const ingest = createEventStore((raw) => ({ shot: normalizeConfirmedShot(raw.id, raw.shot) }));
  return (incoming) => {
    const { ordered, correction } = ingest(incoming);
    return {
      shots: ordered.flatMap(({ shot }) => shot ? [shot] : []),
      ...(correction ? { correction: true } : {}),
    };
  };
}

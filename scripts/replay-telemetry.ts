/**
 * 실제 러닝 기록(S3 running/ 의 rawTelemetry·interpolatedTelemetry jsonl)을
 * v3 측정 엔진에 재생해 거리 정확도를 잰다. (SA-2)
 *
 * 사용:
 *   npx sucrase-node scripts/replay-telemetry.ts <데이터 폴더> [--json 결과.json]
 *   <데이터 폴더>/running/<회원>/<파일>.jsonl 구조 (S3 running/ 을 그대로 받은 것)
 *
 * 실사용자 위치 데이터이므로 데이터는 저장소에 넣지 않는다.
 *
 * 기준 거리: 좌표 폴리라인은 지터로 부풀고 폰 속도값(Doppler)은 기기마다 낮게
 * 읽히므로 둘 다 정답이 아니다. 직선 구간(60초, 끝점 5점 평균 간 직선거리
 * ≥100m, 5점 평활 궤적이 직선에서 4m 이내)의 직선거리는 지터에 거의 안 부풀고
 * 실제 경로보다 길 수 없으므로, 그 구간에서 Doppler 적분을 보정한 비율
 * (런별 중앙값, 구간 5개 이상)을 런 전체 Doppler 적분에 곱해 기준으로 쓴다.
 *
 * 걸음: 원시 기록에는 페도미터 값이 없어 보간 파일의 cadence(걸음/분)로
 * 배달을 흉내 낸다(정수 걸음이 쌓이면 새 샘플, 4초 침묵 뒤 0).
 * "걸음 없음" 열은 페도미터를 못 쓰는 기기의 최악 조건이다.
 */

import * as fs from "fs";
import * as path from "path";
import { createEngineState, engineStep } from "../src/features/run/engine";
import type { RawFix } from "../src/features/run/engine";

interface RawRow {
  timestamp: number;
  latitude: number;
  longitude: number;
  altitude: number;
  speed: number;
  accuracy: number;
  pressure: number;
  course: number;
}
interface InterpRow {
  t: number;
  x: number;
  y: number;
  d: number;
  c: number;
  r: boolean;
}
interface RunResult {
  id: string;
  runS: number;
  old: number;
  v3NoSteps: number;
  v3Steps: number;
  hasCadence: boolean;
  stuckFracNoSteps: number;
  stuckFracSteps: number;
  doppler: number;
  chordRatios: number[];
  reference: number | null;
}

const M_PER_DEG = 111195;
const STRAIGHT_WIN = 60;
const STRAIGHT_END = 5;
const STRAIGHT_MAX_DEV_M = 4;
const STEP_SILENCE_S = 4;

const readJsonl = <T>(f: string): T[] =>
  fs
    .readFileSync(f, "utf8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l) => JSON.parse(l) as T);

const median = (a: number[]) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.floor(s.length / 2)];
};
const quantile = (a: number[], q: number) => {
  const s = [...a].sort((x, y) => x - y);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(q * (s.length - 1))))];
};

function pressureAltitudeM(p: number, alt: number): number {
  return p > 0
    ? 0.3048 * (145366.45 * (1 - Math.pow(p / 1013.25, 0.190284)))
    : alt;
}

/** 엔진 재생. 걸음 포함 여부에 따라 deltaSteps를 흉내 낸다 */
function replay(raw: RawRow[], interp: InterpRow[], useSteps: boolean) {
  let state = createEngineState();
  let total = 0;
  let counted = 0;
  let lastState: string | null = null;
  let runMs = 0;
  let stuckMs = 0;
  let stepAcc = 0;
  let silenceS = 0;
  let sawCadence = false;
  const cumulative = new Array<number>(raw.length).fill(0);

  for (let i = 0; i < raw.length; i++) {
    const p = raw[i];
    const dtS = i > 0 ? (p.timestamp - raw[i - 1].timestamp) / 1000 : 0;
    let deltaSteps: number | null = null;
    if (useSteps) {
      const c = interp[i].c || 0;
      if (c > 0) {
        sawCadence = true;
        silenceS = 0;
        stepAcc += (c / 60) * dtS;
        if (stepAcc >= 1) {
          deltaSteps = Math.floor(stepAcc);
          stepAcc -= deltaSteps;
        }
      } else if (sawCadence) {
        silenceS += dtS;
        if (silenceS >= STEP_SILENCE_S) deltaSteps = 0;
      }
    }
    const fix: RawFix = {
      timestampMs: p.timestamp,
      latitude: p.latitude,
      longitude: p.longitude,
      accuracyM: p.accuracy >= 0 ? p.accuracy : null,
      speedMps: p.speed >= 0 ? p.speed : null,
      courseDeg: p.course >= 0 ? p.course : null,
      altitudeM: pressureAltitudeM(p.pressure, p.altitude),
      deltaSteps,
    };
    const res = engineStep(state, fix);
    state = res.state;
    if (res.snapshot) {
      const d = res.snapshot.totalDistanceM - total;
      total = res.snapshot.totalDistanceM;
      if (interp[i].r !== false) counted += d;
      lastState = res.snapshot.motionState;
    }
    cumulative[i] = counted;
    if (i > 0 && interp[i].r !== false) {
      runMs += dtS * 1000;
      const q = raw[i - 1];
      // 폰 속도값이 확실히 이동 중인데 엔진이 정지로 본 시간
      if (
        lastState === "STATIONARY" &&
        p.speed >= 0.8 &&
        q.speed >= 0.8 &&
        dtS <= 3
      ) {
        stuckMs += dtS * 1000;
      }
    }
  }
  return {
    distance: counted,
    cumulative,
    stuckFrac: runMs ? stuckMs / runMs : 0,
  };
}

/** 직선 구간의 (직선거리 / Doppler 적분) 비율들 */
function straightChordRatios(raw: RawRow[], interp: InterpRow[]): number[] {
  const lat0 = raw[0].latitude;
  const cos = Math.cos((lat0 * Math.PI) / 180);
  const P = raw.map((p) => [
    (p.longitude - raw[0].longitude) * M_PER_DEG * cos,
    (p.latitude - lat0) * M_PER_DEG,
  ]);
  const S = P.map((_, i) => {
    const a = Math.max(0, i - 2);
    const b = Math.min(P.length - 1, i + 2);
    let x = 0;
    let y = 0;
    for (let k = a; k <= b; k++) {
      x += P[k][0];
      y += P[k][1];
    }
    return [x / (b - a + 1), y / (b - a + 1)];
  });
  const mean = (a: number, b: number) => {
    let x = 0;
    let y = 0;
    for (let k = a; k < b; k++) {
      x += P[k][0];
      y += P[k][1];
    }
    return [x / (b - a), y / (b - a)];
  };
  const ratios: number[] = [];
  let i = 0;
  while (i + STRAIGHT_WIN < raw.length) {
    const j = i + STRAIGHT_WIN;
    let ok = true;
    for (let k = i + 1; k <= j; k++) {
      const dt = (raw[k].timestamp - raw[k - 1].timestamp) / 1000;
      if (dt > 1.5 || dt <= 0 || raw[k].speed < 0 || interp[k].r === false) {
        ok = false;
        break;
      }
    }
    if (ok) {
      const A = mean(i, i + STRAIGHT_END);
      const B = mean(j - STRAIGHT_END + 1, j + 1);
      const chord = Math.hypot(B[0] - A[0], B[1] - A[1]);
      if (chord >= 100) {
        const ux = (B[0] - A[0]) / chord;
        const uy = (B[1] - A[1]) / chord;
        let maxDev = 0;
        let maxAlong = -Infinity;
        let backtracked = false;
        for (let k = i; k <= j; k++) {
          const dx = S[k][0] - A[0];
          const dy = S[k][1] - A[1];
          maxDev = Math.max(maxDev, Math.abs(dx * uy - dy * ux));
          const along = dx * ux + dy * uy;
          if (along < maxAlong - STRAIGHT_MAX_DEV_M) {
            backtracked = true;
            break;
          }
          if (along > maxAlong) maxAlong = along;
        }
        if (maxDev <= STRAIGHT_MAX_DEV_M && !backtracked) {
          // 끝점 평균의 시간 중심끼리 Doppler 적분
          const a = i + (STRAIGHT_END - 1) / 2;
          const b = j - (STRAIGHT_END - 1) / 2;
          let dop = 0;
          for (let k = a + 1; k <= b; k++) {
            const dt = (raw[k].timestamp - raw[k - 1].timestamp) / 1000;
            dop += 0.5 * (raw[k].speed + raw[k - 1].speed) * dt;
          }
          if (dop > 0) ratios.push(chord / dop);
          i = j;
          continue;
        }
      }
    }
    i += 10;
  }
  return ratios;
}

function haversine(a: RawRow, b: RawRow): number {
  const R = 6371008.8;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) *
      Math.cos(rad(b.latitude)) *
      Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}

function analyzeRun(id: string, raw: RawRow[], interp: InterpRow[]): RunResult {
  let dopplerOnly = 0;
  let gapFallback = 0;
  let runMs = 0;
  let old = 0;
  for (let i = 1; i < raw.length; i++) {
    if (interp[i].r === false) continue;
    const p = raw[i];
    const q = raw[i - 1];
    const dt = (p.timestamp - q.timestamp) / 1000;
    runMs += dt * 1000;
    old += interp[i].d - interp[i - 1].d;
    // 갭(>3초)은 Doppler가 없으므로 직선으로 채운다 (엔진의 갭 처리와 같은 가정)
    if (p.speed >= 0 && q.speed >= 0 && dt <= 3) {
      dopplerOnly += 0.5 * (p.speed + q.speed) * dt;
    } else {
      gapFallback += haversine(q, p);
    }
  }
  const doppler = dopplerOnly + gapFallback;
  const noSteps = replay(raw, interp, false);
  const steps = replay(raw, interp, true);
  const chordRatios = straightChordRatios(raw, interp);
  return {
    id,
    runS: runMs / 1000,
    old,
    v3NoSteps: noSteps.distance,
    v3Steps: steps.distance,
    hasCadence:
      interp.filter((x) => (x.c || 0) > 0).length / interp.length > 0.5,
    stuckFracNoSteps: noSteps.stuckFrac,
    stuckFracSteps: steps.stuckFrac,
    doppler,
    chordRatios,
    reference:
      chordRatios.length >= 5
        ? dopplerOnly * median(chordRatios) + gapFallback
        : null,
  };
}

function loadRuns(
  root: string,
): { id: string; raw: RawRow[]; interp: InterpRow[] }[] {
  const runs: { id: string; raw: RawRow[]; interp: InterpRow[] }[] = [];
  const runningDir = path.join(root, "running");
  for (const member of fs.readdirSync(runningDir)) {
    const dir = path.join(runningDir, member);
    if (!fs.statSync(dir).isDirectory()) continue;
    const raws: { f: string; rows: RawRow[] }[] = [];
    const interps: InterpRow[][] = [];
    for (const f of fs.readdirSync(dir)) {
      if (!f.endsWith(".jsonl")) continue;
      const rows = readJsonl<Record<string, unknown>>(path.join(dir, f));
      if (!rows.length) continue;
      if ("latitude" in rows[0])
        raws.push({ f, rows: rows as unknown as RawRow[] });
      else if ("d" in rows[0]) interps.push(rows as unknown as InterpRow[]);
    }
    // 보간 파일의 t는 0부터의 상대시간이라 행 수와 첫 좌표로 짝짓는다
    const used = new Set<number>();
    for (const raw of raws) {
      const r0 = raw.rows[0];
      const j = interps.findIndex(
        (it, k) =>
          !used.has(k) &&
          it.length === raw.rows.length &&
          Math.abs(it[0].y - r0.latitude) < 2e-6 &&
          Math.abs(it[0].x - r0.longitude) < 2e-6,
      );
      if (j < 0) continue;
      used.add(j);
      runs.push({
        id: `${member.slice(0, 8)}/${raw.f.slice(0, 8)}`,
        raw: raw.rows,
        interp: interps[j],
      });
    }
  }
  return runs;
}

function report(title: string, rs: RunResult[]) {
  const withRef = rs.filter((r) => r.reference != null);
  console.log(
    `\n== ${title}: 런 ${rs.length}개 (기준 거리 있는 런 ${withRef.length}개)`,
  );
  if (!withRef.length) return;
  const cols: [string, (r: RunResult) => number][] = [
    ["기존 앱 기록", (r) => r.old],
    ["v3 (걸음 없음)", (r) => r.v3NoSteps],
    ["v3 (걸음 있음)", (r) => r.v3Steps],
    ["폰 속도값 적분", (r) => r.doppler],
  ];
  const pct = (x: number) => `${x >= 0 ? "+" : ""}${(x * 100).toFixed(1)}%`;
  for (const [name, get] of cols) {
    const errs = withRef.map((r) => get(r) / (r.reference as number) - 1);
    const total =
      withRef.reduce((s, r) => s + get(r), 0) /
        withRef.reduce((s, r) => s + (r.reference as number), 0) -
      1;
    console.log(
      `  ${name.padEnd(12)} 중앙 ${pct(median(errs))}  합계 ${pct(total)}  ` +
        `p5 ${pct(quantile(errs, 0.05))}  p95 ${pct(quantile(errs, 0.95))}  ` +
        `±3% 이내 ${Math.round((errs.filter((e) => Math.abs(e) <= 0.03).length / errs.length) * 100)}%  ` +
        `10% 넘게 틀림 ${Math.round((errs.filter((e) => Math.abs(e) > 0.1).length / errs.length) * 100)}%`,
    );
  }
  const stuck = (get: (r: RunResult) => number) =>
    rs.filter((r) => get(r) > 0.2).length;
  console.log(
    `  정지 고착(폰 속도 ≥0.8m/s인데 정지 판정) 20% 넘는 런: 걸음 없음 ${stuck((r) => r.stuckFracNoSteps)}개, 걸음 있음 ${stuck((r) => r.stuckFracSteps)}개`,
  );
}

function main() {
  const args = process.argv.slice(2);
  const root = args[0];
  if (!root) {
    console.error(
      "사용: npx sucrase-node scripts/replay-telemetry.ts <데이터 폴더> [--json 결과.json]",
    );
    process.exit(1);
  }
  const jsonIdx = args.indexOf("--json");
  const runs = loadRuns(root);
  const results = runs
    .map((r) => analyzeRun(r.id, r.raw, r.interp))
    .filter((r) => r.runS >= 120 && r.old >= 200 && r.old < 100000);
  report("전체", results);
  report(
    "cadence 있음",
    results.filter((r) => r.hasCadence),
  );
  report(
    "느린 런(8분/km보다 느림)",
    results.filter((r) => r.runS / (r.doppler / 1000) > 480),
  );
  const ratios = results.flatMap((r) => r.chordRatios);
  if (ratios.length) {
    console.log(
      `\n폰 속도값 / 직선거리: 직선 구간 ${ratios.length}개 중앙 ${((1 / median(ratios) - 1) * 100).toFixed(1)}%`,
    );
  }
  if (jsonIdx >= 0 && args[jsonIdx + 1]) {
    fs.writeFileSync(args[jsonIdx + 1], JSON.stringify(results));
  }
}

main();

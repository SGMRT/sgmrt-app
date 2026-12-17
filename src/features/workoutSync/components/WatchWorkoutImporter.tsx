import RunShot, { RunShotHandle } from "@/src/components/share/RunShot";
import { showCompactToast } from "@/src/components/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef, useState } from "react";
import { useWatchWorkoutAutoImport } from "../hooks/useWatchWorkoutAutoImport";
import { wait } from "../utils";
import { WatchRun } from "../watchWorkouts";

/** 지도가 안 그려지면 이만큼 기다린 뒤 썸네일 없이 저장한다 */
const CAPTURE_TIMEOUT_MS = 8000;
/** 지도가 준비된 뒤 타일이 채워질 여유 */
const TILE_SETTLE_MS = 1000;

/**
 * 워치에서만 뛴 러닝을 자동으로 폰 기록에 올린다. 화면에는 보이지 않고,
 * 썸네일을 찍을 지도만 화면 밖에 잠깐 그린다. 다 올리면 토스트를 띄운다.
 */
export function WatchWorkoutImporter() {
    const queryClient = useQueryClient();
    const shotRef = useRef<RunShotHandle>(null);
    const [current, setCurrent] = useState<WatchRun | null>(null);
    const resolveRef = useRef<((uri: string | null) => void) | null>(null);

    const captureThumbnail = useCallback(
        (run: WatchRun) =>
            new Promise<string | null>((resolve) => {
                const timer = setTimeout(() => finish(null), CAPTURE_TIMEOUT_MS);
                const finish = (uri: string | null) => {
                    clearTimeout(timer);
                    resolveRef.current = null;
                    setCurrent(null);
                    resolve(uri);
                };
                resolveRef.current = finish;
                setCurrent(run);
            }),
        []
    );

    const onMapReady = useCallback(async () => {
        const finish = resolveRef.current;
        if (!finish) return;
        await wait(TILE_SETTLE_MS);
        const uri = (await shotRef.current?.capture().catch(() => null)) ?? null;
        // 기다리는 동안 시간이 다 됐으면 이미 끝났다.
        if (resolveRef.current === finish) finish(uri);
    }, []);

    const onImported = useCallback(() => {
        queryClient.invalidateQueries({ queryKey: ["runs"] });
        showCompactToast("애플 헬스데이터 연동 완료");
    }, [queryClient]);

    useWatchWorkoutAutoImport({ captureThumbnail, onImported });

    if (!current) return null;
    return (
        <RunShot
            ref={shotRef}
            title=""
            fileName="runImage.jpg"
            telemetries={current.telemetries}
            type="thumbnail"
            onMapReady={onMapReady}
        />
    );
}

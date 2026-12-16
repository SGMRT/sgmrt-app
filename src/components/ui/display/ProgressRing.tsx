/**
 * 차오르는 고리.
 *
 * 진행 바(`ProgressBar`)와 하는 말은 같다. 다른 것은 자리다. 바는 가로로
 * 길어 카드 한 줄을 통째로 가져가고, 고리는 네모난 자리에 들어가 숫자
 * 옆에 설 수 있다. 위젯처럼 "이름 / 큰 숫자 / 작은 그림" 으로 짜인
 * 카드에서는 그림이 가로줄이 아니라 덩어리여야 한다.
 *
 * 12시에서 시작해 시계 방향으로 돈다. 사람이 시계를 읽는 방향이고,
 * 차오르는 양을 각으로 말할 때 다른 시작점은 설명이 필요해진다.
 */
import {
    Canvas,
    Circle,
    Path,
    Skia,
    SweepGradient,
    type SkPath,
    vec,
} from "@shopify/react-native-skia";
import { useEffect } from "react";
import {
    useDerivedValue,
    useReducedMotion,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { goalProgressGradient } from "@/src/design-system/tokens/gradient";
import { duration, easing } from "@/src/design-system/tokens/motion";

interface ProgressRingProps {
    /** 0 에서 1 사이. 1 을 넘기면 1 로 본다 */
    progress: number;
    /** 바깥 지름 */
    size?: number;
    /** 고리의 굵기 */
    stroke?: number;
    /** 아직 차오르지 않은 자리의 색 */
    trackColor?: string;
}

/**
 * 차오르지 않은 자리가 왜 흰색인가.
 *
 * 면 토큰(`uiUp`)을 쓰지 않는다. 이 고리가 들어가는 카드는 지도 위에 떠
 * 있어 뒤로 무엇이 지나갈지 알 수 없다. 불투명한 회색을 깔면 밝은 지도
 * 위에서는 그 고리만 어둡게 떠 보이고 어두운 지도 위에서는 사라진다.
 * 진행 바가 같은 까닭으로 같은 값을 쓴다.
 */
const TRACK = "rgba(255, 255, 255, 0.14)";

export function ProgressRing({
    progress,
    size = 56,
    stroke = 7,
    trackColor = TRACK,
}: ProgressRingProps) {
    const reduceMotion = useReducedMotion();
    const value = useSharedValue(0);

    /**
     * 목표를 바꾸고 돌아오면 고리가 새 값으로 흘러간다.
     *
     * 처음 그릴 때도 0 에서 자란다. 숫자는 이미 적혀 있는데 고리만
     * 비어 있다가 차오르는 것이 아니라, 둘이 같은 말을 하되 고리가
     * 그 말을 시간으로 한 번 더 하는 것이다.
     */
    useEffect(() => {
        const next = Math.max(0, Math.min(1, progress));
        value.value = reduceMotion
            ? next
            : withTiming(next, {
                  duration: duration.normal * 3,
                  easing: easing.out,
              });
    }, [progress, reduceMotion, value]);

    const r = (size - stroke) / 2;
    const inset = stroke / 2;
    const d = size - stroke;

    const arc = useDerivedValue<SkPath>(() => {
        // 0 일 때 호를 그리면 둥근 끝 때문에 점 하나가 찍힌다.
        // 아직 한 걸음도 안 뗀 것과 아주 조금 뗀 것은 달라야 한다.
        if (value.value < 0.002) return Skia.Path.Make();
        // Skia 2.14부터 SkPath는 바꿀 수 없어 PathBuilder로 만든다.
        return Skia.PathBuilder.Make()
            .addArc(Skia.XYWHRect(inset, inset, d, d), -90, value.value * 360)
            .build();
    }, [inset, d]);

    return (
        <Canvas style={{ width: size, height: size }}>
            <Circle
                cx={size / 2}
                cy={size / 2}
                r={r}
                color={trackColor}
                style="stroke"
                strokeWidth={stroke}
            />
            <Path
                path={arc}
                style="stroke"
                strokeWidth={stroke}
                strokeCap="round"
            >
                {/* 띠와 같은 색을 쓴다. 가로로 흐르던 것을 각으로 돌렸을
                    뿐이라, 12시에서 시작해 한 바퀴를 채우도록 돌려 둔다. */}
                <SweepGradient
                    c={vec(size / 2, size / 2)}
                    start={-90}
                    end={270}
                    colors={[...goalProgressGradient.colors]}
                    positions={[...goalProgressGradient.locations]}
                />
            </Path>
        </Canvas>
    );
}

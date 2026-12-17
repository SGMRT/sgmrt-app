/**
 * 반짝임.
 *
 * 네 갈래 별이다. 갈래 사이가 안쪽으로 파여 끝이 뾰족해지는, 빛이
 * 튀는 순간을 그린 모양이다.
 *
 * 주사위와 달리 입체로 그리지 않는다. 반짝임은 실제로도 두께가 없는
 * 것이라, 평면으로 그리는 것이 근사가 아니라 제 모습이다. 깊이는
 * 모양이 아니라 **색의 결**이 맡는다. 위는 흰빛, 아래로 갈수록 라임이
 * 차오른다. 레퍼런스의 오팔 같은 느낌이 거기서 나온다.
 *
 * 누르면 한 바퀴 돈다. 네 갈래가 90도마다 같은 모양이라 90도만 돌려도
 * 한 바퀴처럼 보이지만, 그러면 너무 금방 끝나 돌았다는 느낌이 남지
 * 않는다. 360도를 다 돈다. 도는 동안 살짝 부풀었다 돌아오는 것이
 * "새로 뽑았다" 는 기별이 된다.
 */
import {
    Canvas,
    Group,
    LinearGradient,
    Path,
    Skia,
    vec,
} from "@shopify/react-native-skia";
import { forwardRef, useImperativeHandle, useMemo } from "react";
import {
    useDerivedValue,
    useSharedValue,
    withTiming,
} from "react-native-reanimated";
import { shuffleSpin, shuffleSpinEasing } from "@/src/design-system/tokens/motion";

/**
 * 갈래 끝까지의 거리. 아이콘 한 변의 절반을 1 로 본 값.
 *
 * 0.875 는 20pt 안에서 17.5pt 를 차지한다는 뜻이고, 이는 선 아이콘들이
 * 쓰는 폭(17.3)과 같은 자리다. 아이콘마다 제 크기를 가지면 나란히 놓일
 * 때 한 줄로 안 보인다.
 */
const REACH = 0.875;

/**
 * 갈래 사이가 파인 깊이. 작을수록 날카롭다.
 *
 * 0.22 는 20pt 에서 갈래가 바늘처럼 가늘어지지 않으면서도 별이 아니라
 * 반짝임으로 읽히는 자리다. 0.4 를 넘기면 네잎클로버처럼 보인다.
 */
const WAIST = 0.22;

/**
 * 갈래가 휘는 정도.
 *
 * 1 에 가까울수록 곡선이 꼭짓점 쪽으로 당겨져 갈래가 가늘고 길어진다.
 */
const BEND = 0.56;

/** 도는 동안 가장 부푼 크기 */
const POP = 1.14;

/**
 * 색이 차오르기 시작하는 자리.
 *
 * 0 으로 두면 꼭대기부터 색이 섞여 몸통이 통째로 라임이 된다.
 * 레퍼런스의 오팔은 몸의 대부분이 뿌연 흰빛이고 색은 아래쪽에만
 * 번진다. 그 늦은 번짐이 "안에서 배어 나온다" 는 느낌을 만든다.
 */
const BLOOM = 0.46;

type Props = {
    /** 아이콘 한 변 */
    size?: number;
    /** 위쪽 색. 아래로 갈수록 `accent` 로 바뀐다 */
    color: string;
    /** 아래쪽 색 */
    accent: string;
};

export type SparkleIconHandle = {
    /** 한 바퀴 돌린다. 돌기 전과 같은 자리에 앉는다 */
    spin: () => void;
};

export const SparkleIcon = forwardRef<SparkleIconHandle, Props>(
    ({ size = 20, color, accent }: Props, ref) => {
        /** 0 에서 1 까지. 1 이 한 바퀴다 */
        const turn = useSharedValue(0);

        useImperativeHandle(ref, () => ({
            spin: () => {
                turn.value = 0;
                turn.value = withTiming(1, {
                    duration: shuffleSpin,
                    easing: shuffleSpinEasing,
                });
            },
        }));

        const half = size / 2;

        /**
         * 네 갈래를 한 번에 그린다.
         *
         * 끝점 넷을 위·오른쪽·아래·왼쪽에 두고, 이웃한 두 끝점 사이를
         * 가운데 쪽으로 당긴 곡선으로 잇는다. 당기는 점을 두 끝점과
         * 파인 자리 사이에 두면 갈래가 안쪽으로 패며 끝이 뾰족해진다.
         */
        const path = useMemo(() => {
            const r = REACH * half;
            const w = WAIST * r;
            // Skia 2.14부터 SkPath는 바꿀 수 없어 PathBuilder로 만든다.
            const p = Skia.PathBuilder.Make();

            /** 끝점 넷. 화면 좌표라 위가 -y 다 */
            const tips = [
                [0, -r],
                [r, 0],
                [0, r],
                [-r, 0],
            ];

            for (let i = 0; i < 4; i++) {
                const a = tips[i];
                const b = tips[(i + 1) % 4];
                /** 두 갈래 사이 파인 자리 */
                const mx = ((a[0] + b[0]) / 2) * (w / r) * Math.SQRT2;
                const my = ((a[1] + b[1]) / 2) * (w / r) * Math.SQRT2;

                if (i === 0) p.moveTo(half + a[0], half + a[1]);
                p.cubicTo(
                    half + a[0] + (mx - a[0]) * BEND,
                    half + a[1] + (my - a[1]) * BEND,
                    half + b[0] + (mx - b[0]) * BEND,
                    half + b[1] + (my - b[1]) * BEND,
                    half + b[0],
                    half + b[1],
                );
            }
            p.close();
            return p.build();
        }, [half]);

        /**
         * 돌면서 부푼다.
         *
         * 부풂은 돌기의 절반쯤에서 가장 크고 끝에서 제자리로 온다.
         * 끝까지 커져 있으면 눌린 뒤 아이콘이 커진 채로 남은 것처럼
         * 보인다.
         */
        const transform = useDerivedValue(() => {
            const t = turn.value;
            const pop = 1 + (POP - 1) * Math.sin(t * Math.PI);
            return [{ rotate: t * Math.PI * 2 }, { scale: pop }];
        });

        return (
            <Canvas style={{ width: size, height: size }}>
                <Group origin={vec(half, half)} transform={transform}>
                    <Path path={path} style="fill">
                        <LinearGradient
                            start={vec(half, 0)}
                            end={vec(half, size)}
                            colors={[color, color, accent]}
                            positions={[0, BLOOM, 1]}
                        />
                    </Path>
                </Group>
            </Canvas>
        );
    },
);

SparkleIcon.displayName = "SparkleIcon";

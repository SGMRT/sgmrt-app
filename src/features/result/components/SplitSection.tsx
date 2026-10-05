import { Section, Typography } from "@/src/components/ui";
import { Telemetry } from "@/src/apis/types/run";
import { useMemo } from "react";
import { StyleSheet, View } from "react-native";
import { darkTheme } from "@/src/design-system/themes/dark";
import { spacing } from "@/src/design-system/tokens/spacing";
// runUtils.ts 는 @deprecated 로 표시된 하위 호환 껍데기이고
// 내보내는 목록을 손으로 적어 둬서 새로 더한 것이 빠져 있다.
import {
    getFormattedPace,
    getRunSplits,
    getRunTime,
} from "@/src/utils/runUtils/index";

/**
 * 1km 마다 끊어 보여 주는 구간 기록.
 *
 * 평균 페이스 하나로는 어떻게 달렸는지 알 수 없다. 앞이 빨랐는지 뒤가 빨랐는지,
 * 어디서 쉬었는지는 구간을 끊어야 보인다.
 *
 * 줄 사이에 선을 두지 않는다. 숫자가 세로로 줄을 맞추고 있어 칸이 이미 갈리고,
 * 선을 더하면 표가 되어 값보다 격자가 먼저 눈에 들어온다.
 *
 * 숫자는 다른 섹션(`statValue`, 26)보다 한 단계 작은 `statValueCompact`(20)
 * 다. 줄마다 서넛씩 되풀이되는 자리라 같은 크기로 두면 구간표가 화면을
 * 메워, 정작 보러 온 거리와 평균 페이스보다 먼저 눈에 들어온다.
 * 구간은 평균을 거드는 것이지 주인이 아니다.
 */
interface SplitSectionProps {
    telemetries: Telemetry[];
}

export const SplitSection = ({ telemetries }: SplitSectionProps) => {
    const splits = useMemo(() => getRunSplits(telemetries), [telemetries]);

    if (splits.length === 0) return null;

    // 센서가 아예 없는 기록이면 그 칸을 통째로 뺀다.
    // "--" 로 채운 칸이 줄마다 늘어서면 빈 칸이 기록인 척한다.
    const hasBpm = splits.some((s) => s.bpm !== null);

    return (
        <Section
            title="구간 기록"
            titleColor="white"
            titleVariant="sectionhead"
            glassEdge
        >
            <View>
                <View style={styles.row}>
                    <Typography variant="body2" color="gray40" style={styles.km}>
                        km
                    </Typography>
                    <Typography variant="body2" color="gray40" style={styles.cell}>
                        시간
                    </Typography>
                    <Typography variant="body2" color="gray40" style={styles.cell}>
                        페이스
                    </Typography>
                    {hasBpm && (
                        <Typography variant="body2" color="gray40" style={styles.cell}>
                            심박
                        </Typography>
                    )}
                </View>

                {splits.map((split) => (
                    <View key={split.index} style={styles.row}>
                        {/* 구간 번호는 잰 값이 아니라 줄 이름이다.
                            값과 같은 크기로 두면 무엇을 보러 왔는지 흐려지고,
                            마지막 토막의 "0.54" 는 칸을 넘겨 두 줄로 깨진다. */}
                        <Typography
                            variant="body2"
                            color="gray40"
                            style={styles.km}
                        >
                            {split.isPartial
                                ? (split.distanceM / 1000).toFixed(2)
                                : split.index}
                        </Typography>
                        <Typography
                            variant="statValueCompact"
                            color="white"
                            style={styles.cell}
                        >
                            {getRunTime(split.durationSec, "HH:MM:SS_IF_HH_EXISTS")}
                        </Typography>
                        <Typography
                            variant="statValueCompact"
                            color="white"
                            style={styles.cell}
                        >
                            {getFormattedPace(split.paceSecPerKm)}
                        </Typography>
                        {hasBpm && (
                            <Typography
                                variant="statValueCompact"
                                color="white"
                                style={styles.cell}
                            >
                                {split.bpm ?? "--"}
                            </Typography>
                        )}
                    </View>
                ))}
            </View>
        </Section>
    );
};

const styles = StyleSheet.create({
    row: {
        flexDirection: "row",
        alignItems: "center",
        paddingVertical: spacing[8],
    },
    // 구간 번호는 좁게 두고 나머지가 남은 폭을 똑같이 나눈다.
    km: {
        width: 52,
    },
    cell: {
        flex: 1,
    },
});

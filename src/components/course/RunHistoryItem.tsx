import { GhostIcon } from "@/assets/svgs/svgs";
import { Typography } from "@/src/components/ui";
import { GlassEdge } from "@/src/design-system/atoms/GlassEdge";
import { TimeOfDaySurface } from "@/src/design-system/atoms/TimeOfDaySurface";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { getTimeOfDay } from "@/src/utils/runUtils/index";
import { Image, Pressable, StyleSheet, View } from "react-native";

/** 오른쪽에 서는 코스 그림 카드의 한 변. */
const COURSE_CARD = 84;

export interface RunHistoryItemProps {
    mode: "SOLO" | "GHOST";
    name: string;
    courseName: string | null;
    /** 달린 시각. 카드에 깔리는 빛의 색을 정한다. */
    startedAt: number;
    /** 그날 달린 길의 그림. */
    imageUrl: string | null;
    distance: number;
    duration: number;
    averagePace: number;
    onShowHistory: () => void;
    isSelected: boolean;
}

/**
 * 기록 한 줄.
 *
 * 이름이 맨 위에 혼자 선다. 한때 이름과 코스 이름이 한 줄에 나란히 있었는데,
 * 그러면 "어느 러닝인가" 와 "어디를 달렸나" 가 같은 무게로 읽혀 목록을 훑을 때
 * 둘을 한 번에 지나치게 된다. 먼저 읽을 것 하나를 위에 두고 나머지를 아래로
 * 내리면 눈이 한 줄에 한 가지만 받는다.
 *
 * 카드에는 달린 시각의 빛이 깔린다. 결과 화면의 첫 카드와 같은 것이다.
 * 목록을 훑을 때 글자를 읽기 전에 아침 기록과 저녁 기록이 갈린다.
 *
 * 오른쪽에는 그날 달린 길의 그림이 카드로 선다. 수치만 적힌 줄에서는
 * 어느 러닝이 어느 러닝인지 숫자를 읽어야 알 수 있지만, 길의 모양은
 * 한눈에 다르다.
 */
export const RunHistoryItem = ({
    mode,
    name,
    courseName,
    startedAt,
    imageUrl,
    distance,
    duration,
    averagePace,
    onShowHistory,
    isSelected,
}: RunHistoryItemProps) => {
    return (
        <Pressable style={styles.card} onPress={onShowHistory}>
            <TimeOfDaySurface timeOfDay={getTimeOfDay(startedAt)} />
            <GlassEdge radius={radius.base} />

            <View style={styles.row}>
                <View style={styles.left}>
                    <View style={styles.title}>
                        {mode === "GHOST" && (
                            <View style={styles.ghost}>
                                <GhostIcon
                                    width={13}
                                    height={8.13}
                                    color={darkTheme.primary}
                                />
                            </View>
                        )}
                        <Typography
                            variant="headline"
                            color={isSelected ? "white" : "gray20"}
                            numberOfLines={1}
                            style={styles.titleText}
                        >
                            {name}
                        </Typography>
                    </View>

                    {courseName && (
                        <Typography
                            variant="caption1"
                            color="gray50"
                            numberOfLines={1}
                        >
                            {courseName}
                        </Typography>
                    )}

                    {/* 이름이 무엇을 달렸는지 말하고, 이 줄이 얼마나 달렸는지
                        말한다. 이름 아래 설명을 먼저 두고 수치를 그 아래로
                        내리는 것은, 수치가 이름을 거드는 것이지 이름과
                        겨루는 것이 아니기 때문이다. */}
                    <View style={styles.stats}>
                        <Stat label="거리" value={`${distance.toFixed(2)}km`} />
                        <Stat
                            label="시간"
                            value={getRunTime(
                                duration,
                                "HH:MM:SS_IF_HH_EXISTS"
                            )}
                        />
                        <Stat
                            label="페이스"
                            value={getFormattedPace(averagePace)}
                        />
                    </View>
                </View>

                {/* 길의 그림. 그림이 없는 기록도 있으므로 자리를 비워 두지
                    않고 아예 세우지 않는다. 빈 네모가 서면 그림이 아직
                    안 온 것인지 없는 것인지 알 수 없다. */}
                {imageUrl ? (
                    <View style={styles.courseCard}>
                        <Image
                            source={{ uri: imageUrl }}
                            style={styles.courseImage}
                            resizeMode="cover"
                        />
                    </View>
                ) : null}
            </View>
        </Pressable>
    );
};

/**
 * 수치 한 칸.
 *
 * 이름이 위, 값이 아래다. 값을 먼저 읽고 그것이 무엇인지 되묻는 것보다,
 * 무엇인지 알고 값을 받는 편이 훑을 때 빠르다.
 */
function Stat({ label, value }: { label: string; value: string }) {
    return (
        <View style={styles.stat}>
            <Typography variant="caption1" color="gray50">
                {label}
            </Typography>
            <Typography variant="statValueCompact" color="white">
                {value}
            </Typography>
        </View>
    );
}

const styles = StyleSheet.create({
    card: {
        backgroundColor: darkTheme.ui01,
        borderRadius: radius.base,
        overflow: "hidden",
    },
    row: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[16],
        padding: spacing[16],
    },
    left: {
        flex: 1,
        gap: spacing[4],
    },
    title: {
        flexDirection: "row",
        alignItems: "center",
        gap: spacing[6],
    },
    // 이름이 길어도 고스트 표시를 줄 밖으로 밀어내지 않는다
    titleText: {
        flexShrink: 1,
    },
    ghost: {
        width: 20,
        height: 20,
        borderRadius: radius.sm,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: darkTheme.primaryO,
    },
    // 수치는 이름과 설명보다 한 칸 더 떨어진다. 성격이 다른 묶음이다
    stats: {
        flexDirection: "row",
        gap: spacing[16],
        marginTop: spacing[8],
    },
    stat: {
        gap: spacing[2],
    },
    /**
     * 길의 그림이 담기는 카드.
     *
     * 모서리는 바깥 카드(`base`, 12)보다 한 단계 작은 `md`(8)다.
     * 같은 값으로 두면 안쪽 카드가 바깥 카드의 모서리에 눌려 보인다.
     */
    courseCard: {
        width: COURSE_CARD,
        height: COURSE_CARD,
        borderRadius: radius.md,
        overflow: "hidden",
        backgroundColor: darkTheme.ui03,
    },
    /**
     * 그림에는 아주 옅은 흰 테두리를 두른다.
     *
     * 어두운 그림이 어두운 카드 위에 놓이면 어디까지가 그림인지 사라진다.
     * 회색이 아니라 흰색을 쓰는 것은, 회색은 아래 깔린 면의 색을 받아
     * 그림 가장자리의 때처럼 보이기 때문이다.
     */
    courseImage: {
        width: "100%",
        height: "100%",
        borderWidth: 1,
        borderColor: "rgba(255, 255, 255, 0.10)",
        borderRadius: radius.md,
    },
});

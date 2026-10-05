import { Section, Typography } from "@/src/components/ui";
import { spacing } from "@/src/design-system/tokens/spacing";
import { ReactNode } from "react";
import { StyleSheet, View } from "react-native";

interface ChartCardProps {
    /** 무엇을 그린 그래프인지. 카드의 제목이 된다. */
    title: string;
    /**
     * 제목 맞은편에 서는 한 줄 요약.
     *
     * 그래프는 "어떻게 달렸나" 를 보여 주지만 "그래서 얼마였나" 는 말하지
     * 않는다. 평균 하나를 같은 줄에 두면 그래프를 읽지 않고 지나가는
     * 사람도 숫자 하나는 가져간다.
     */
    summary?: string;
    children: ReactNode;
}

/**
 * 그래프를 담는 카드.
 *
 * 예전에는 그래프가 카드 없이 화면에 바로 놓이고, 그 위에 작은 탭 모양
 * 꼬리표가 붙어 이름을 달았다. 같은 화면의 다른 내용(운동 강도·고도·구간
 * 기록)은 모두 카드에 담겨 있어서, 그래프만 바닥에 깔린 그림처럼 보이고
 * 이름표도 그 화면에서 혼자 쓰는 모양이었다.
 *
 * 같은 `Section` 에 담으면 제목이 서는 자리와 여백이 다른 카드와 같아지고,
 * 꼬리표라는 모양을 하나 줄일 수 있다.
 */
export function ChartCard({ title, summary, children }: ChartCardProps) {
    return (
        <Section
            title={title}
            titleColor="white"
            titleVariant="sectionhead"
            glassEdge
            titleRightChildren={
                summary ? (
                    <View style={styles.summary}>
                        <Typography variant="body3" color="gray50">
                            평균
                        </Typography>
                        <Typography variant="subhead2" color="white">
                            {summary}
                        </Typography>
                    </View>
                ) : undefined
            }
        >
            {children}
        </Section>
    );
}

const styles = StyleSheet.create({
    summary: {
        flexDirection: "row",
        alignItems: "baseline",
        gap: spacing[4],
    },
});

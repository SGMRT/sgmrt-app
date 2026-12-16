import { Breeze } from "@/assets/icons/icons";
import { FlagIcon, TimerIcon, VoltIcon } from "@/assets/svgs/svgs";
import {
    getCourse,
    getPacemakerByCourseId,
    getPacemakerDetail,
} from "@/src/apis";
import IntervalTimeline from "@/src/components/chart/interval/IntervalTimeline";
import { Header, Section, Typography } from "@/src/components/ui";
import BottomAgreementButton from "@/src/components/sign/BottomAgreementButton";
import { darkTheme } from "@/src/design-system/themes/dark";
import { radius } from "@/src/design-system/tokens/radius";
import { spacing } from "@/src/design-system/tokens/spacing";
import { convertToName } from "@/src/features/pacemaker/utils/convertToName";
import { useRunPermissionCheck } from "@/src/features/run/hooks/useStartRun";
import { getFormattedPace, getRunTime } from "@/src/utils/runUtils";
import { useQuery } from "@tanstack/react-query";
import { Image } from "expo-image";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useMemo } from "react";
import {
    ScrollView,
    StyleProp,
    StyleSheet,
    View,
    ViewStyle,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { Divider } from "@/src/design-system/atoms/Divider";

export default function Ghosty() {
    const { courseId } = useLocalSearchParams();
    const router = useRouter();
    const checkRunPermissions = useRunPermissionCheck();

    const { data: course } = useQuery({
        queryKey: ["course", Number(courseId)],
        queryFn: () => getCourse(Number(courseId)),
    });

    const { data: pacemakerSummary } = useQuery({
        queryKey: ["pacemaker", Number(courseId)],
        queryFn: () => getPacemakerByCourseId(Number(courseId)),
    });

    const { data: pacemakerDetail } = useQuery({
        queryKey: [
            "pacemakerDetail",
            pacemakerSummary?.pacemakerSummaryResponse.id!,
        ],
        queryFn: () =>
            getPacemakerDetail(pacemakerSummary?.pacemakerSummaryResponse.id!),
        enabled: !!pacemakerSummary?.pacemakerSummaryResponse.id,
    });

    // useMemo
    const ghostyName = useMemo(() => {
        return convertToName(
            pacemakerSummary?.pacemakerSummaryResponse.runningType
        );
    }, [pacemakerSummary?.pacemakerSummaryResponse.runningType]);

    return (
        <SafeAreaView style={styles.flexibleContainer}>
            <Header titleText={course?.name ?? ""} />
            <ScrollView
                contentContainerStyle={styles.scrollViewContentContainer}
                style={styles.flexibleContainer}
            >
                <View style={styles.ghostyContainer}>
                    <Typography variant="headline" color="white">
                        {ghostyName}가 생성되었어요
                    </Typography>
                    <View style={styles.ghostyImageContainer}>
                        <Image source={Breeze} style={styles.ghostyImage} />
                    </View>
                </View>
                {/* <Section containerStyle={styles.ghostyMessageContainer}>
                    <Typography
                        variant="body1"
                        color="gray20"
                        style={styles.ghostyMessageText}
                    >
                        아직은 어린 고스티예요{"\n"}
                        러닝을 즐기다 보면{"\n"}
                        어느새 성장해있을지도 몰라요!
                    </Typography>
                </Section> */}
                <Section
                    title={(course?.name ?? "") + " 플랜"}
                    titleColor="white"
                    titleVariant="sectionhead"
                    containerStyle={styles.planContainer}
                    centerTitle
                >
                    <PlanSummary
                        distanceKm={
                            pacemakerDetail?.pacemakerResponse.goalKm ?? 0
                        }
                        estimatedTime={
                            pacemakerDetail?.pacemakerResponse
                                .expectedMinutes ?? 0
                        }
                        pace={pacemakerDetail?.pacemakerResponse.pace ?? 0}
                    />
                    {pacemakerDetail?.pacemakerResponse && (
                        <PlanSection style={styles.planInterval}>
                            <IntervalTimeline
                                pacemaker={pacemakerDetail?.pacemakerResponse}
                            />
                        </PlanSection>
                    )}
                    <PlanSection>
                        <Typography
                            variant="caption1"
                            color="gray20"
                            style={{ textAlign: "center" }}
                        >
                            {pacemakerDetail?.pacemakerResponse.runningTip}
                        </Typography>
                    </PlanSection>
                </Section>
            </ScrollView>
            <BottomAgreementButton
                title="고스티와 러닝 시작"
                isActive
                onPress={async () => {
                    // 앱을 켤 때 건강 권한을 묻지 않으므로 여기서 먼저 확인한다.
                    if (!(await checkRunPermissions())) return;
                    router.push({
                        pathname: "/run/[courseId]/[ghostRunningId]",
                        params: {
                            courseId: courseId as string,
                            ghostRunningId: "-1",
                            ghostyId:
                                pacemakerSummary?.pacemakerSummaryResponse.id,
                        },
                    });
                }}
                topStroke
            />
        </SafeAreaView>
    );
}

const PlanSummary = ({
    distanceKm,
    estimatedTime,
    pace,
}: {
    distanceKm: number;
    estimatedTime: number;
    pace: number;
}) => {
    return (
        <PlanSection style={styles.planSummarySection}>
            <PlanItem
                icon={<FlagIcon color={darkTheme.primary} />}
                value={distanceKm.toFixed(1).toString()}
                description="거리(km)"
            />
            <Divider direction="vertical" />
            <PlanItem
                icon={<TimerIcon color={darkTheme.primary} />}
                value={getRunTime(Math.floor(estimatedTime * 60), "HH:MM:SS")}
                description="예상 시간"
            />

            <Divider direction="vertical" />
            <PlanItem
                icon={<VoltIcon color={darkTheme.primary} />}
                value={getFormattedPace(Math.floor(pace * 60))}
                description="최고 페이스"
            />
        </PlanSection>
    );
};

const PlanSection = ({
    style,
    children,
}: {
    style?: StyleProp<ViewStyle>;
    children: React.ReactNode;
}) => {
    return <View style={[styles.planSection, style]}>{children}</View>;
};

const PlanItem = ({
    icon,
    value,
    description,
}: {
    icon: React.ReactNode;
    value: string;
    description: string;
}) => {
    return (
        <View style={{ alignItems: "center" }}>
            <View style={{ flexDirection: "row", alignItems: "center" }}>
                {icon && icon}
                <Typography variant="subhead1" color="gray20">
                    {value}
                </Typography>
            </View>
            <Typography variant="body2" color="gray60">
                {description}
            </Typography>
        </View>
    );
};

const styles = StyleSheet.create({
    // 바깥 Section 안에 놓이는 카드 안의 카드다.
    planSection: {
        paddingHorizontal: spacing[16],
        paddingVertical: spacing[12],
        backgroundColor: darkTheme.uiUp,
        borderRadius: radius.md,
    },
    planSummarySection: {
        gap: spacing[12],
        flexDirection: "row",
        justifyContent: "center",
        alignItems: "center",
    },
    scrollViewContentContainer: {
        marginTop: spacing[20],
        marginBottom: spacing[8],
        alignItems: "center",
        marginHorizontal: spacing[16],
    },
    flexibleContainer: {
        flex: 1,
    },
    ghostyContainer: {
        width: "100%",
        alignItems: "center",
    },
    ghostyImageContainer: {
        alignItems: "center",
        marginHorizontal: 95,
    },
    ghostyImage: {
        width: "100%",
        aspectRatio: 1.46,
        resizeMode: "contain",
    },
    ghostyMessageContainer: {
        width: "100%",
        marginBottom: spacing[20],
        alignItems: "center",
    },
    ghostyMessageText: {
        textAlign: "center",
    },
    planContainer: {
        width: "100%",
    },
    planInterval: {
        paddingBottom: spacing[20],
    },
});

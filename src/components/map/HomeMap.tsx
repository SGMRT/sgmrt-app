import { getCourses } from "@/src/apis";
import { CourseResponse } from "@/src/apis/types/course";
import { usePinnedCourses } from "@/src/features/pacemaker/hooks/usePinnedCourses";
import { useAppPermissions } from "@/src/features/permission/useAppPermissions";
import { useAuthStore } from "@/src/store/authState";
import { devLog } from "@/src/utils/devLog";
import {
    calculateCenter,
    calculateZoomLevelFromSize,
    Coordinate,
    getDistance,
} from "@/src/utils/mapUtils";
import { trackAmplitude } from "@/src/utils/trackAmplitude";
import { BottomSheetModal } from "@gorhom/bottom-sheet";
import { Camera } from "@rnmapbox/maps";
import { Position } from "@rnmapbox/maps/lib/typescript/src/types/Position";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";
import { useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, View } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CourseListView from "../course/CourseListView";
import { ActionButton, StyledBottomSheet, TAB_BAR_HEIGHT_FLAT } from "@/src/components/ui";
import CourseMarkers from "./CourseMarkers";
import MapViewWrapper from "./MapViewWrapper";
import { HomeBottomModal } from "./HomeBottomModal";
import { ListBottomSheetHandle } from "./ListBottomSheetHandle";
import { spacing } from "@/src/design-system/tokens/spacing";

interface HomeMapProps {
    courseType: "all" | "my";
    showListView: boolean;
    setShowListView: (showListView: boolean) => void;
    mapBottomSheetRef: React.RefObject<BottomSheetModal | null>;
    refreshKey: number;
    onRefreshableChange?: (v: boolean) => void;
    /** 코스 시트가 열리고 닫힘을 알린다. 열려 있는 동안 탭 바를 숨긴다. */
    onCourseSheetChange?: (open: boolean) => void;
}

const ZOOM_THRESHOLD = 14.5;

/** 접혀 있을 때의 코스 목록 시트 높이. 아래 snapPoints 의 첫 칸이다. */
const LIST_SHEET_COLLAPSED = 64;

/**
 * 지도 위에 얹는 것들이 비켜 가야 하는 화면 아래 영역.
 *
 * 탭 바(둥근 윗면이 없는 변형)와 그 위에 접혀 있는 코스 목록 시트가 쌓인 높이다.
 * 곧 접힌 시트의 윗선이고, 지도가 제 표기와 조작을 올려 둘 수 있는 가장 아래다.
 *
 * 예전에는 이 자리에 130, 155 두 값이 따로 적혀 있었다. 탭 바도 시트도
 * 그런 높이였던 적이 없어, 한쪽을 고쳐도 다른 쪽이 따라오지 않았고
 * 실제로 로고가 시트보다 38 위에 떠 있었다. 쌓인 것에서 끌어낸다.
 */
const MAP_BOTTOM_STACK = TAB_BAR_HEIGHT_FLAT + LIST_SHEET_COLLAPSED;

/** "러닝 시작" 이 접힌 시트 위로 떠 있는 높이와 제 높이. */
const PRIMARY_ACTION_BOTTOM = MAP_BOTTOM_STACK + spacing[16];
const PRIMARY_ACTION_HEIGHT = 54;

const CONTROL_PANEL_HEIGHT = 48;

type VisibleBounds = {
    sw: Position;
    ne: Position;
};

export default function HomeMap({
    courseType,
    showListView,
    setShowListView,
    mapBottomSheetRef,
    refreshKey,
    onRefreshableChange,
    onCourseSheetChange,
}: HomeMapProps) {
    const { bottom } = useSafeAreaInsets();
    const deviceHeight = Dimensions.get("window").height;
    const router = useRouter();

    const [activeCourse, setActiveCourse] = useState<CourseResponse | null>(
        null
    );
    const [center, setCenter] = useState<Position | null>(null);
    const [distance, setDistance] = useState(5000);

    const lastRef = useRef({
        center: null as Position | null,
        distance: 5000,
    });
    const cameraRef = useRef<Camera>(null);
    const firstRenderRef = useRef(true);

    const [zoomLevel, setZoomLevel] = useState(16);
    const { requestOptional, requestOrAlert } = useAppPermissions();
    const { uuid } = useAuthStore();

    const handlePresentModalPress = () => {
        mapBottomSheetRef.current?.present();
    };

    const onClickCourse = (course: CourseResponse) => {
        setActiveCourse(course);

        trackAmplitude("course_detail_view", {
            course_id: course.id,
            is_own_course: course.ownerUuid === uuid,
        });

        const coordinates: Coordinate[] = [];

        course.telemetries.forEach((telemetry) => {
            coordinates.push({ lat: telemetry.lat, lng: telemetry.lng });
        });

        const center = calculateCenter(coordinates);
        const zoomLevel = calculateZoomLevelFromSize(
            center.size,
            center.latitude
        );

        cameraRef.current?.setCamera({
            centerCoordinate: [center.longitude, center.latitude],
            zoomLevel: zoomLevel,
            padding: {
                paddingTop: 0,
                // 지도 위 요소를 비켜 가는 값이라 간격 스케일 대상이 아니다
                paddingBottom: 200,
                paddingLeft: 0,
                paddingRight: 0,
            },
        });
    };

    const onZoomLevelChanged = useCallback(
        (currentZoomLevel: number) => {
            const isHighZoom = zoomLevel > ZOOM_THRESHOLD;
            const isCurrentHighZoom = currentZoomLevel > ZOOM_THRESHOLD;

            // 줌 레벨의 '상태' (고배율/저배율)가 변경되었을 때만 업데이트
            if (isHighZoom !== isCurrentHighZoom) {
                setZoomLevel(currentZoomLevel);
            }
        },
        [zoomLevel]
    );

    /**
     * 내 위치 단추의 자리.
     *
     * "러닝 시작" 과 세로 가운데를 맞춘다. 화면 아래에 떠 있는 조작이 둘인데
     * 높이가 어긋나면 두 줄로 읽혀, 지도를 덮는 띠가 두 겹이 된다.
     * 한 줄에 세우면 지도가 그만큼 더 열린다.
     *
     * 그 자리에서 Mapbox 로고와 겹치지만 괜찮다. 로고는 뒤에 깔린 표기이고,
     * 단추는 손이 닿는 것이다. 겹치는 쪽은 로고의 왼쪽 끝 일부뿐이다.
     */
    const controlPannelPosition = useAnimatedStyle(() => {
        const actionCenter =
            deviceHeight - PRIMARY_ACTION_BOTTOM - PRIMARY_ACTION_HEIGHT / 2;
        return { top: actionCenter - CONTROL_PANEL_HEIGHT / 2 };
    });

    const markRefreshable = useCallback(
        (v: boolean) => {
            onRefreshableChange?.(v);
        },
        [onRefreshableChange]
    );

    const onRegionDidChange = (event: any) => {
        if (!center) return;

        const newCenter: Position = event.properties.center;
        const visibleBounds: VisibleBounds = event.properties.bounds;

        const [centerLng, centerLat] = newCenter;
        const { sw, ne } = visibleBounds;

        const horiz = getDistance(
            { lat: centerLat, lng: sw[0] },
            { lat: centerLat, lng: ne[0] }
        );

        const vert = getDistance(
            { lat: sw[1], lng: centerLng },
            { lat: ne[1], lng: centerLng }
        );

        const minSide = Math.min(horiz, vert);
        const radius = Math.min(Math.round(minSide / 2), 10000);

        setDistance(radius);
        setCenter(newCenter);

        if (!lastRef.current.center) {
            lastRef.current.center = newCenter;
            lastRef.current.distance = radius;
            markRefreshable(true);
        } else if (
            getDistance(
                {
                    lat: lastRef.current.center[1]!,
                    lng: lastRef.current.center[0]!,
                },
                { lat: newCenter[1]!, lng: newCenter[0]! }
            ) > 500 ||
            Math.abs(lastRef.current.distance - radius) > 500
        ) {
            lastRef.current.center = newCenter;
            lastRef.current.distance = radius;
            markRefreshable(true);
        }
    };

    useEffect(() => {
        trackAmplitude("main_screen_view", {
            version: "v2",
        });
    }, []);

    const { data: courses } = useQuery({
        queryKey: ["courses", refreshKey],
        queryFn: async () => {
            markRefreshable(false);
            const courses = await getCourses({
                lat: center![1]!,
                lng: center![0]!,
                radiusM: distance,
            });
            trackAmplitude("gotten_courses_info", {
                lat: center![1]!,
                lng: center![0]!,
                distance: distance,
                courses_count: courses.length,
            });
            return courses;
        },
        placeholderData: keepPreviousData,
        enabled: !!center && !!distance,
    });

    const { mergedCourses, isLoading: isPinnedCoursesLoading } =
        usePinnedCourses({ baseCourses: courses ?? [] });

    // activeCourse가 변경되었을 때, 실제 코스 데이터에서 찾아서 업데이트
    useEffect(() => {
        if (!activeCourse || !mergedCourses) return;
        const canonicalCourse = mergedCourses.find(
            (c) => c.id === activeCourse.id
        );
        if (canonicalCourse && canonicalCourse !== activeCourse) {
            setActiveCourse(canonicalCourse);
        }
    }, [activeCourse, mergedCourses]);

    useEffect(() => {
        if (firstRenderRef.current && mergedCourses) {
            firstRenderRef.current = false;
            setActiveCourse(mergedCourses[0]);
        }
    }, [mergedCourses]);

    const initializeCenter = useCallback(() => {
        if (center) return;
        try {
            Location.getCurrentPositionAsync({
                accuracy: Location.Accuracy.BestForNavigation,
            }).then((location) => {
                setCenter([
                    location.coords.longitude,
                    location.coords.latitude,
                ]);
            });
        } catch (error) {
            onRefreshableChange?.(true);
            devLog("위치 정보 조회 실패", error);
        }
    }, [center, onRefreshableChange]);

    useEffect(() => {
        initializeCenter();
    }, [initializeCenter]);

    useEffect(() => {
        setShowListView(false);
        mapBottomSheetRef.current?.dismiss();
    }, [courseType, setShowListView, mapBottomSheetRef]);

    const listBottomSheetRef = useRef<BottomSheetModal>(null);

    /**
     * 목록 시트가 돌아갈 자리.
     *
     * 정렬 시트가 열리면 목록 시트는 접혀 자리를 비킨다. 시트 둘이 겹쳐 서면
     * 어느 것이 지금 받고 있는 시트인지, 뒤엣것이 아직 살아 있는지 알 수 없다.
     * 닫을 때 처음부터 열듯 펼치면 사용자가 잡아 둔 높이가 사라지므로,
     * 접기 직전의 자리를 기억했다가 그 자리로 되돌린다.
     */
    const listSheetIndexRef = useRef(0);
    const sortSheetOpenRef = useRef(false);

    const onListSheetChange = (index: number) => {
        // 정렬 시트 때문에 접힌 것은 사용자가 고른 자리가 아니다
        if (sortSheetOpenRef.current) return;
        if (index >= 0) listSheetIndexRef.current = index;
    };

    const onSortSheetChange = (open: boolean) => {
        if (open === sortSheetOpenRef.current) return;
        sortSheetOpenRef.current = open;
        if (open) {
            listBottomSheetRef.current?.collapse();
        } else {
            listBottomSheetRef.current?.snapToIndex(listSheetIndexRef.current);
        }
    };

    const onClickCourseInfo = (course: CourseResponse) => {
        listBottomSheetRef.current?.collapse();
        onClickCourse(course);
        setShowListView(false);
        handlePresentModalPress();
    };

    if (isPinnedCoursesLoading) {
        return <></>;
    }

    return (
        <>
            <MapViewWrapper
                onZoomLevelChanged={onZoomLevelChanged}
                controlPannelPosition={controlPannelPosition}
                onRegionDidChange={onRegionDidChange}
                cameraRef={cameraRef}
                // Mapbox 가 그리는 오너먼트는 세이프에어리어 안쪽을 기준으로 앉는다.
                // 우리 좌표는 화면 바닥 기준이라 홈 인디케이터 높이만큼 어긋나므로
                // 그 몫을 미리 뺀다.
                logoPosition={{
                    bottom: MAP_BOTTOM_STACK + spacing[8] - bottom,
                    left: 10,
                }}
                // 저작권 안내는 로고 바로 옆에 붙인다.
                // 오른쪽 끝에 혼자 서면 "러닝 시작" 과 같은 높이에서 맞은편에
                // 점 하나가 떠 양쪽이 겨룬다. 표기끼리 한 덩어리로 모으면
                // 지도를 읽는 데 끼어들지 않으면서 찾을 사람은 찾을 수 있다.
                // 로고보다 4 높다. 글자보다 작은 동그라미라
                // 아래를 맞추면 가운데가 처져 보인다.
                // 가로는 로고 글자가 끝나는 93 에서 2 띄운 자리다.
                attributionPosition={{
                    bottom: MAP_BOTTOM_STACK + spacing[12] - bottom,
                    left: 95,
                }}
                onTap={() => {
                    setActiveCourse(null);
                    mapBottomSheetRef.current?.dismiss();
                }}
            >
                {mergedCourses?.map((course) => (
                    <CourseMarkers
                        key={course.id}
                        course={course}
                        activeCourseId={activeCourse?.id ?? -1}
                        onClickCourse={onClickCourseInfo}
                        zoomLevel={zoomLevel}
                    />
                ))}
            </MapViewWrapper>
            <ActionButton
                type="text"
                text="러닝 시작"
                style={{
                    position: "absolute",
                    bottom: 149,
                    alignSelf: "center",
                }}
                onPress={async () => {
                    const hk = await requestOptional("HEALTHKIT");

                    const ok = await requestOrAlert(
                        "SENSORS",
                        "러닝 중 측정을 위해 권한이 필요해요"
                    );

                    if (!ok) {
                        return;
                    } else {
                        router.push("/run/solo");
                    }
                }}
            />
            <StyledBottomSheet
                ref={listBottomSheetRef}
                onChange={onListSheetChange}
                // 목록 시트는 주 행동을 달고 있지 않아 탭 바와 같이 선다.
                // 탭 바 바로 위에서 멈춰야 아래 내용이 가리지 않는다.
                // 예전에는 세이프에어리어 + 36 이었다. 이 기기에서만 우연히
                // 탭 바 높이와 같았고, 홈 인디케이터가 없는 기기에서는 어긋났다.
                bottomInset={TAB_BAR_HEIGHT_FLAT}
                snapPoints={[LIST_SHEET_COLLAPSED, 290, "66%"]}
                index={0}
                handleComponent={ListBottomSheetHandle}
            >
                <View style={{ height: 20 }} />
                <CourseListView
                    courses={mergedCourses ?? []}
                    selectedCourse={activeCourse}
                    onShowCourseInfo={onClickCourseInfo}
                    maxHeight={Dimensions.get("window").height - 500}
                    onSortSheetChange={onSortSheetChange}
                />
                <View style={{ height: 10 }} />
            </StyledBottomSheet>
            <HomeBottomModal
                bottomSheetRef={mapBottomSheetRef}
                modalType={showListView ? "list" : courseType}
                activeCourse={activeCourse}
                courses={mergedCourses ?? []}
                onClickCourse={onClickCourse}
                onClickCourseInfo={onClickCourseInfo}
                backdropOpacity={0.1}
                onChange={(index) => onCourseSheetChange?.(index >= 0)}
            />
        </>
    );
}

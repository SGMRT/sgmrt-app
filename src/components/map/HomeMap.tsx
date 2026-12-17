import { getCourses } from "@/src/apis";
import { CourseResponse } from "@/src/apis/types/course";
import { usePinnedCourses } from "@/src/features/pacemaker/hooks/usePinnedCourses";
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
import type { Position } from "geojson";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import * as Location from "expo-location";
import { usePathname, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Dimensions, View } from "react-native";
import { useAnimatedStyle } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import CourseListView from "../course/CourseListView";
import { StyledBottomSheet, useTabBarHeight } from "@/src/components/ui";
import CourseMarkers from "./CourseMarkers";
import MapViewWrapper from "./MapViewWrapper";
import { HomeBottomModal } from "./HomeBottomModal";
import { ListBottomSheetHandle } from "./ListBottomSheetHandle";
import { spacing } from "@/src/design-system/tokens/spacing";
import { floatingGap } from "@/src/design-system/tokens/floating";
import { useCourseSheet } from "@/src/store/courseSheet";
import { useForegroundLocationGranted } from "@/src/features/permission/useForegroundLocationGranted";
import { mapHeaderHeight, screenGutter } from "@/src/design-system/tokens/layout";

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

export const CONTROL_PANEL_HEIGHT = 48;
/** 지도 조작 줄이 탭 바 위 여백(`floatingGap`)에서 더 띄우는 거리. */
export const MAP_CONTROL_LIFT = 16;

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
    const { bottom, top } = useSafeAreaInsets();
    const deviceHeight = Dimensions.get("window").height;
    const router = useRouter();
    const pathname = usePathname();
    const tabBarHeight = useTabBarHeight();

    /**
     * 코스 목록 시트.
     *
     * 여는 단추는 모든 화면의 탭 바에 있고 시트는 지도에만 있다. 둘을 잇는
     * 손잡이를 화면이 들고 나눠 주던 때는 지도 화면만 단추를 가질 수 있었다.
     * 탭이 고정되면서 다른 화면에서도 눌리므로, 신호는 화면 밖(store)에서 받고
     * 시트 자신은 여기서만 들고 있는다.
     */
    const listBottomSheetRef = useRef<BottomSheetModal>(null);
    const openCoursesSignal = useCourseSheet((s) => s.openSignal);
    const closeCoursesSignal = useCourseSheet((s) => s.closeSignal);
    const setCoursesOpen = useCourseSheet((s) => s.setOpen);

    useEffect(() => {
        if (openCoursesSignal === 0) return;
        listBottomSheetRef.current?.snapToIndex(0);
    }, [openCoursesSignal]);

    useEffect(() => {
        if (closeCoursesSignal === 0) return;
        listBottomSheetRef.current?.close();
    }, [closeCoursesSignal]);

    /**
     * 지도를 떠나면 목록도 닫는다.
     *
     * 탭을 옮겨도 이 화면은 메모리에 그대로 남는다. 그래서 아무것도 하지
     * 않으면 시트가 기록 화면 뒤에서 열린 채로 있고, 탭 바의 `코스` 도
     * 켜진 채로 보인다. 실제로 기록 탭에서 `기록` 과 `코스` 가 둘 다
     * 라임이었다.
     *
     * 닫아 두면 지도로 돌아왔을 때 늘 지도부터 보인다. 코스를 고르던 중에
     * 다른 탭을 눌렀다면 그것은 코스 고르기를 그만둔 것이다.
     */
    useEffect(() => {
        if (pathname.includes("/home")) return;
        listBottomSheetRef.current?.close();
        setCoursesOpen(false);
    }, [pathname, setCoursesOpen]);

    /**
     * 지도 위에 얹는 것들이 비켜 가야 하는 화면 아래 영역.
     *
     * 예전에는 여기에 접힌 코스 목록 시트(64)가 늘 깔려 있었다.
     * 목록을 탭 바 옆 단추로 여닫게 되면서 그 띠가 사라졌고,
     * 지도는 탭 바 바로 위까지 쓸 수 있게 됐다.
     *
     * 예전에는 이 자리에 130, 155 두 값이 따로 적혀 있었다. 탭 바도 시트도
     * 그런 높이였던 적이 없어, 한쪽을 고쳐도 다른 쪽이 따라오지 않았고
     * 실제로 로고가 시트보다 38 위에 떠 있었다. 쌓인 것에서 끌어낸다.
     */
    const mapBottomStack = tabBarHeight + floatingGap;

    /**
     * 지도 위에 떠 있는 조작이 서는 높이.
     *
     * 예전에는 "러닝 시작" 이 이 자리에 있었고 내 위치 단추가 그와 세로 가운데를
     * 맞췄다. 러닝 시작이 탭 바 한가운데로 옮겨 가면서 맞출 상대가 없어졌지만,
     * 지도가 제 조작을 올려 둘 수 있는 가장 아래라는 뜻은 그대로다.
     */
    const mapControlBottom = mapBottomStack + MAP_CONTROL_LIFT;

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
     * 지도가 쓸 수 있는 가장 아래에 세운다. 그 자리에서 Mapbox 로고와 겹치지만
     * 괜찮다. 로고는 뒤에 깔린 표기이고 단추는 손이 닿는 것이다.
     * 겹치는 쪽은 로고의 왼쪽 끝 일부뿐이다.
     */
    const controlPannelPosition = useAnimatedStyle(() => {
        return {
            top: deviceHeight - mapControlBottom - CONTROL_PANEL_HEIGHT,
        };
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

    // 처음 설치했을 때는 위치 권한을 이 화면에서 묻는다. 허용된 뒤에 중심을 잡는다.
    const locationGranted = useForegroundLocationGranted();

    const initializeCenter = useCallback(() => {
        if (center || !locationGranted) return;
        Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.BestForNavigation,
        })
            .then((location) => {
                setCenter([
                    location.coords.longitude,
                    location.coords.latitude,
                ]);
            })
            .catch((error) => {
                onRefreshableChange?.(true);
                devLog("위치 정보 조회 실패", error);
            });
    }, [center, locationGranted, onRefreshableChange]);

    // 처음 위치를 못 받으면 새로고침 버튼이 뜬다. 그 버튼(refreshKey)이 다시 잡게 한다.
    // 중심이 이미 있으면 initializeCenter 가 아무것도 하지 않는다.
    useEffect(() => {
        initializeCenter();
    }, [initializeCenter, refreshKey]);

    useEffect(() => {
        setShowListView(false);
        mapBottomSheetRef.current?.dismiss();
    }, [courseType, setShowListView, mapBottomSheetRef]);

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
        // 정렬 시트 때문에 닫힌 것은 사용자가 고른 자리가 아니다
        if (sortSheetOpenRef.current) return;
        if (index >= 0) listSheetIndexRef.current = index;
        setCoursesOpen(index >= 0);
    };

    const onSortSheetChange = (open: boolean) => {
        if (open === sortSheetOpenRef.current) return;
        sortSheetOpenRef.current = open;
        if (open) {
            // 접힌 칸이 없어졌으므로 비키는 방법은 닫는 것뿐이다.
            // 두 시트가 같은 자리에서 맞물려 바뀌고, 정렬이 끝나면
            // 목록이 접히기 직전의 높이로 되돌아온다.
            listBottomSheetRef.current?.close();
        } else {
            listBottomSheetRef.current?.snapToIndex(listSheetIndexRef.current);
        }
    };

    const onClickCourseInfo = (course: CourseResponse) => {
        listBottomSheetRef.current?.close();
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
                // 가로는 화면 가장자리 여백(16)에 맞춘다. 예전에는 10 이었다.
                // 시트가 떠 있는 카드가 되면서 그 왼쪽 가장자리가 16 에 섰고,
                // 10 에 있던 로고의 동그라미가 시트 밖으로 6 삐져나와
                // 시트를 펼칠 때마다 왼쪽에서 반달이 보였다.
                logoPosition={{
                    bottom: mapBottomStack + spacing[8] - bottom,
                    left: screenGutter,
                }}
                // 저작권 안내는 로고 바로 옆에 붙인다.
                // 오른쪽 끝에 혼자 서면 "러닝 시작" 과 같은 높이에서 맞은편에
                // 점 하나가 떠 양쪽이 겨룬다. 표기끼리 한 덩어리로 모으면
                // 지도를 읽는 데 끼어들지 않으면서 찾을 사람은 찾을 수 있다.
                // 로고보다 4 높다. 글자보다 작은 동그라미라
                // 아래를 맞추면 가운데가 처져 보인다.
                // 가로는 로고 글자가 끝나는 자리에서 2 띄운다.
                // 로고가 10 에서 16 으로 옮겨 가며 같이 6 밀렸다.
                attributionPosition={{
                    bottom: mapBottomStack + spacing[12] - bottom,
                    left: 101,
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
            <StyledBottomSheet
                ref={listBottomSheetRef}
                onChange={onListSheetChange}
                // 목록 시트는 주 행동을 달고 있지 않아 탭 바와 같이 선다.
                // 탭 바 바로 위에서 멈춰야 아래 내용이 가리지 않는다.
                // 예전에는 세이프에어리어 + 36 이었다. 이 기기에서만 우연히
                // 탭 바 높이와 같았고, 홈 인디케이터가 없는 기기에서는 어긋났다.
                /**
                 * 시트는 화면 바닥까지 내려간다.
                 *
                 * 한때 탭 바 위(`tabBarHeight + floatingGap`)에서 멈췄다.
                 * 겹치지 않으니 잘리지는 않았지만, 시트 아래에 탭 바 높이만큼
                 * 빈 띠가 남아 그 자리로 지도가 비쳤다. 지도가 못 뜨는 자리에서는
                 * 그 띠가 순수한 검정이라, 떠 있는 알약이 검은 받침 위에 놓인
                 * 것처럼 보였다.
                 *
                 * 바닥까지 내려보내면 알약 뒤에 시트 면이 깔려 받침이 사라지고,
                 * 유리가 비칠 것을 갖는다. 내용이 탭 바 밑으로 들어가는 문제는
                 * 시트 높이를 자식에게 물려주는 대신 **내용 쪽에서** 탭 바
                 * 높이만큼 아래를 비워 푼다(`CourseListView`).
                 */
                bottomInset={0}
                /**
                 * 날씨 머리글 아래에서 시작한다.
                 *
                 * 퍼센트로 어림하지 않는다. 같은 92% 라도 기기마다 머리글
                 * 아래 남는 자리가 달라, 한 기기에서 맞추면 다른 기기에서는
                 * 시트가 날씨를 덮거나 그 아래가 빈다. 비켜야 할 것의 높이를
                 * 그대로 넘기면 어느 화면에서든 같은 자리에 선다.
                 */
                topInset={top + mapHeaderHeight + floatingGap}
                /**
                 * 한 칸뿐이고, 그 칸이 비켜 선 자리를 다 쓴다.
                 *
                 * 예전에는 [290, "66%"] 두 칸이었고 `코스` 를 누르면 66% 로
                 * 열렸다. 코스 한 줄이 120 이라 66% 에서는 두 줄 반이 보였고,
                 * 목록을 열었는데 목록보다 지도가 더 넓은 모양이 됐다.
                 * 코스를 고르러 연 시트이므로 열렸을 때는 목록이 주인이라야 한다.
                 *
                 * 접힌 칸을 없앤 것은 여는 길이 하나이기 때문이다. `코스` 탭이
                 * 열고 같은 탭이나 쓸어내림이 닫는다. 중간 칸은 그 사이에
                 * 아무도 멈추지 않는 자리였다.
                 */
                snapPoints={["100%"]}
                index={-1}
                enablePanDownToClose
                handleComponent={ListBottomSheetHandle}
            >
                <CourseListView
                    courses={mergedCourses ?? []}
                    selectedCourse={activeCourse}
                    onShowCourseInfo={onClickCourseInfo}
                    onSortSheetChange={onSortSheetChange}
                />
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

import {
    Camera,
    CircleLayer,
    Image,
    Images,
    LocationPuck,
    MapView,
    ShapeSource,
    StyleImport,
    UserTrackingMode,
    Viewport,
} from "@rnmapbox/maps";
import { type ComponentProps, useCallback, useRef, useState } from "react";
import { Image as RNImage, StyleSheet, View } from "react-native";

import {
    ArrowP,
    ArrowW,
    Bearing,
    Puck,
    Puck2,
    Puck3,
} from "@/assets/icons/icons";
import ControlPannel from "./ControlPannel";
import { MapAttributionButton } from "./MapAttributionButton";
import { radius } from "@/src/design-system/tokens/radius";
import { darkTheme } from "@/src/design-system/themes/dark";

type TrackPhase = "idle" | "follow" | "heading";

interface MapViewWrapperProps {
    children?: React.ReactNode;
    onZoomLevelChanged?: (zoomLevel: number) => void;
    controlPannelPosition?: any;
    controlEnabled?: boolean;
    center?: {
        latitude: number;
        longitude: number;
    };
    maxZoomLevel?: number;
    zoom?: number;
    showPuck?: boolean;
    onRegionDidChange?: (event: any) => void;
    onDidFinishLoadingMap?: () => void;
    ref?: React.RefObject<MapView | null>;
    cameraRef?: React.RefObject<Camera | null>;
    logoEnabled?: boolean;
    logoPosition?: any;
    attributionEnabled?: boolean;
    attributionPosition?: any;
    onTap?: () => void;
}

export default function MapViewWrapper({
    children,
    onZoomLevelChanged,
    controlPannelPosition,
    controlEnabled = true,
    center,
    zoom = 12,
    showPuck = true,
    onRegionDidChange,
    ref,
    cameraRef,
    logoEnabled = true,
    logoPosition = { bottom: 10, left: 10 },
    attributionEnabled = true,
    attributionPosition = { bottom: 8, right: 0 },
    maxZoomLevel = 16,
    onDidFinishLoadingMap,
    onTap,
}: MapViewWrapperProps) {
    const [phase, setPhase] = useState<TrackPhase>("follow");
    const [followUserMode, setFollowUserMode] = useState(
        UserTrackingMode.Follow
    );
    const lastZoomRef = useRef<number | null>(null);

    const onStatusChanged = (status: any) => {
        if (status?.to?.kind === "idle") {
            setPhase("idle");
            setFollowUserMode(UserTrackingMode.Follow);
        }
    };

    // 단일 버튼 토글: idle → follow → heading → idle
    const onToggleTracking = useCallback(() => {
        setPhase((prev) => {
            if (prev === "idle") {
                setFollowUserMode(UserTrackingMode.Follow);
                return "follow";
            } else if (prev === "follow") {
                setFollowUserMode(UserTrackingMode.FollowWithHeading);
                return "heading";
            } else {
                // prev === "heading"
                setFollowUserMode(UserTrackingMode.Follow);
                return "idle";
            }
        });
    }, []);

    const followEnabled =
        controlEnabled && (phase === "follow" || phase === "heading");

    const touchCapturedRef = useRef(false);

    return (
        <View style={{ flex: 1, position: "relative" }}>
            <MapView
                ref={ref}
                style={{ flex: 1 }}
                scaleBarEnabled={false}
                logoEnabled={logoEnabled}
                logoPosition={logoPosition}
                attributionPosition={attributionPosition}
                // Mapbox 가 그리는 (i) 는 끈다. 대신 같은 일을 하는
                // MapAttributionButton 을 우리 색으로 아래에 둔다.
                attributionEnabled={false}
                styleURL="mapbox://styles/sgmrt/cmbx0w1xy002701sod2z821zr"
                scrollEnabled={controlEnabled}
                zoomEnabled={controlEnabled}
                onCameraChanged={(event) => {
                    const currentZoom = event.properties.zoom;
                    if (currentZoom !== lastZoomRef.current) {
                        lastZoomRef.current = currentZoom;
                        onZoomLevelChanged?.(currentZoom);
                    }
                }}
                onMapIdle={(event) => {
                    onRegionDidChange?.(event);
                }}
                onTouchStart={() => {
                    touchCapturedRef.current = true;
                }}
                onTouchEnd={() => {
                    if (touchCapturedRef.current) {
                        onTap?.();
                    }
                }}
                onTouchMove={() => {
                    touchCapturedRef.current = false;
                }}
                onDidFinishLoadingMap={() => {
                    onDidFinishLoadingMap?.();
                }}
            >
                <Images>
                    <Image name="topImage">
                        <View style={styles.topImage} />
                    </Image>
                    <Image name="bearingImage">
                        <RNImage source={Bearing} style={styles.bearing} />
                    </Image>
                    <Image name="puck">
                        <RNImage source={Puck} />
                    </Image>
                    <Image name="puck2">
                        <RNImage source={Puck2} />
                    </Image>
                    <Image name="puck3">
                        <RNImage source={Puck3} />
                    </Image>
                    <Image name="arrow-p">
                        <RNImage source={ArrowP} />
                    </Image>
                    <Image name="arrow-w">
                        <RNImage source={ArrowW} />
                    </Image>
                </Images>
                <StyleImport
                    id="basemap"
                    // rnmapbox 10.1의 config 타입이 string만 받던 때 "none"을 넣었다.
                    // 10.3은 show* 값을 boolean으로 정의하지만, SDK 업그레이드에서 지도
                    // 모습이 바뀌지 않도록 값은 그대로 두고 타입만 맞춘다 (SA-12 메모 참고).
                    config={
                        {
                            theme: "monochrome",
                            lightPreset: "night",
                            showPlaceLabels: "none",
                            showRoadLabels: "none",
                            showPointOfInterestLabels: "none",
                            showTransitLabels: "none",
                            show3dObjects: "none",
                        } as unknown as ComponentProps<typeof StyleImport>["config"]
                    }
                    existing={true}
                />
                <Camera
                    minZoomLevel={10}
                    maxZoomLevel={maxZoomLevel}
                    followZoomLevel={zoom}
                    animationDuration={0}
                    followUserLocation={followEnabled}
                    followUserMode={followUserMode}
                    centerCoordinate={
                        center ? [center.longitude, center.latitude] : undefined
                    }
                    zoomLevel={zoom}
                    ref={cameraRef}
                />
                <ShapeSource
                    id="z-index-source"
                    shape={{
                        type: "FeatureCollection",
                        features: [],
                    }}
                >
                    {Array.from({ length: 15 }).map((_, index) =>
                        index === 0 ? (
                            <CircleLayer
                                key={`z-index-${index + 1}`}
                                id={`z-index-${index + 1}`}
                            />
                        ) : (
                            <CircleLayer
                                key={`z-index-${index + 1}`}
                                id={`z-index-${index + 1}`}
                                aboveLayerID={`z-index-${index}`}
                            />
                        )
                    )}
                </ShapeSource>
                {children}
                <Viewport onStatusChanged={onStatusChanged} />
                {showPuck && (
                    <LocationPuck
                        topImage="topImage"
                        bearingImage="bearingImage"
                        puckBearing="heading"
                        puckBearingEnabled={true}
                    />
                )}
            </MapView>
            {attributionEnabled && (
                <MapAttributionButton position={attributionPosition} />
            )}
            {controlEnabled && (
                <ControlPannel
                    phase={phase}
                    onToggleTracking={onToggleTracking}
                    controlPannelPosition={controlPannelPosition}
                />
            )}
        </View>
    );
}

const styles = StyleSheet.create({
    topImage: {
        width: 18,
        height: 18,
        backgroundColor: darkTheme.primary,
        borderRadius: radius.full,
    },
    bearing: {
        width: 60,
        height: 60,
    },
});

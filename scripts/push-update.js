const path = require("path");
const fs = require("fs/promises");
const spawnAsync = require("@expo/spawn-async");

const projectRoot = path.resolve(__dirname, "..");

// 현재 크리티컬 인덱스를 가져오고, 필요한 경우 증가시킨다
async function getAndMaybeBumpCriticalIndex(shouldBump) {
    const p = path.join(projectRoot, ".criticalIndex");
    let v = 0;
    try {
        v = Number(await fs.readFile(p, "utf-8")) || 0;
    } catch {}
    const next = shouldBump ? v + 1 : v;
    await fs.writeFile(p, String(next), "utf-8");
    return next;
}

async function main() {
    const args = process.argv.slice(2);
    const opts = {
        message: "",
        channel: "",
        environment: "",
        critical: false,
        platform: "all",
    };

    for (let i = 0; i < args.length; i++) {
        const a = args[i];
        if (a === "-m" || a === "--message") opts.message = args[++i] || "";
        else if (a === "-c" || a === "--critical") opts.critical = true;
        else if (a === "-ch" || a === "--channel")
            opts.channel = args[++i] || "";
        else if (a === "-e" || a === "--environment")
            opts.environment = args[++i] || "";
        else if (a === "-p" || a === "--platform")
            opts.platform = args[++i] || "all";
    }

    if (!opts.message || !opts.channel) {
        console.log(
            'Usage: node scripts/push-update.js -m "message" --channel production|staging|preview [--environment <EAS 환경 이름>] [--critical] [--platform ios|android|all]'
        );
        process.exit(1);
    }

    // 앱 묶음에 들어갈 환경 변수(지도 토큰, 서버 주소 등)를 이 컴퓨터의 env 파일이 아니라
    // EAS 서버에 저장된 값에서 가져온다. 따로 정하지 않으면 채널과 같은 이름의 환경을 쓴다.
    if (!opts.environment) opts.environment = opts.channel;

    const criticalIndex = await getAndMaybeBumpCriticalIndex(opts.critical);
    const env = {
        ...process.env,
        CRITICAL_INDEX: String(criticalIndex),
        UPDATE_CHANNEL: opts.channel,
    };

    console.log(
        `Pushing update with critical index ${criticalIndex} to channel ${opts.channel} with environment ${opts.environment} (platform: ${opts.platform})`
    );
    console.log(`Options: ${JSON.stringify(opts)}`);

    // 플랫폼별로 나누어 실행
    const platforms =
        opts.platform === "all"
            ? ["ios", "android"]
            : [opts.platform.toLowerCase()];

    for (const p of platforms) {
        console.log(`\nRunning EAS update for ${p.toUpperCase()}...`);
        await spawnAsync(
            "eas",
            [
                "update",
                "--message",
                opts.message,
                "--channel",
                opts.channel,
                "--environment",
                opts.environment,
                "--platform",
                p,
            ],
            { stdio: "inherit", cwd: projectRoot, env }
        );
    }
}

main().catch((e) => {
    console.error(e);
    process.exit(1);
});

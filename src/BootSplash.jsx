import React, { useEffect, useRef, useState } from "react";

const SHOP_LOGO = `${import.meta.env.BASE_URL}splash/SHOP.svg`;

const PUFFY_ITEMS = [
  `${import.meta.env.BASE_URL}splash/PRINT.svg`,
  `${import.meta.env.BASE_URL}splash/UNROCHER.svg`,
  `${import.meta.env.BASE_URL}splash/CRAFT.svg`,
  `${import.meta.env.BASE_URL}splash/DEV.svg`,
];

const STEP_DURATIONS = {
  logoFadeIn: 900,
  logoHold: 700,
  logoFadeOut: 700,
  puffyFadeIn: 1200,
  puffyHold: 1100,
  puffyFadeOut: 900,
  appFadeOut: 320,
};

const EASE_SOFT = "cubic-bezier(0.22, 1, 0.36, 1)";
const CROSSFADE_MS = 260;

function pickRandom(items = [], prev = "") {
  const filtered = items.filter(Boolean);
  if (filtered.length === 0) return "";
  if (filtered.length === 1) return filtered[0];
  const pool = filtered.filter((item) => item !== prev);
  const targetPool = pool.length > 0 ? pool : filtered;
  return targetPool[Math.floor(Math.random() * targetPool.length)];
}

function preloadImage(src) {
  return new Promise((resolve, reject) => {
    if (!src) {
      reject(new Error("image src missing"));
      return;
    }
    const img = new Image();
    img.onload = () => resolve(src);
    img.onerror = () => reject(new Error(`image load failed: ${src}`));
    img.src = src;
  });
}

export default function BootSplash({
  visible,
  onFinish,
  background = "linear-gradient(180deg, #eef9fb 0%, #f7fbfb 58%, #ffffff 100%)",
  maxLogoWidth = 180,
}) {
  const prevPuffyRef = useRef("");
  const timersRef = useRef([]);
  // onFinish を ref に退避して useEffect の依存から外す
  // （親が毎レンダーで新しい関数参照を渡してもスプラッシュが再起動しなくなる）
  const onFinishRef = useRef(onFinish);
  useEffect(() => { onFinishRef.current = onFinish; }, [onFinish]);

  const [mounted, setMounted] = useState(visible);
  const [bgVisible, setBgVisible] = useState(false);
  const [shopReady, setShopReady] = useState(false);
  const [puffyReady, setPuffyReady] = useState(false);
  const [currentPuffy, setCurrentPuffy] = useState("");
  const [shopOpacity, setShopOpacity] = useState(0);
  const [puffyOpacity, setPuffyOpacity] = useState(0);

  const clearTimers = () => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current = [];
  };

  useEffect(() => {
    let cancelled = false;
    clearTimers();

    if (!visible) {
      setBgVisible(false);
      setShopOpacity(0);
      setPuffyOpacity(0);

      const unmountId = window.setTimeout(() => {
        if (!cancelled) setMounted(false);
      }, STEP_DURATIONS.appFadeOut);
      timersRef.current.push(unmountId);

      return () => {
        cancelled = true;
        clearTimers();
      };
    }

    const nextPuffy = pickRandom(PUFFY_ITEMS, prevPuffyRef.current);
    prevPuffyRef.current = nextPuffy;

    setMounted(true);
    setBgVisible(true);
    setShopReady(false);
    setPuffyReady(false);
    setCurrentPuffy(nextPuffy);
    setShopOpacity(0);
    setPuffyOpacity(0);

    Promise.allSettled([preloadImage(SHOP_LOGO), preloadImage(nextPuffy)]).then((results) => {
      if (cancelled) return;

      const shopOk = results[0]?.status === "fulfilled";
      const puffyOk = results[1]?.status === "fulfilled";

      if (!shopOk) console.error("BootSplash SHOP.svg load failed:", SHOP_LOGO);
      if (!puffyOk) console.error("BootSplash random puffy load failed:", nextPuffy);

      setShopReady(shopOk);
      setPuffyReady(puffyOk);

      if (!shopOk && !puffyOk) {
        const failId = window.setTimeout(() => {
          if (cancelled) return;
          setBgVisible(false);
          setMounted(false);
        }, 120);
        timersRef.current.push(failId);
        return;
      }

      let t = 80;

      if (shopOk) {
        const shopFadeInAt = t;
        const shopFadeOutAt = shopFadeInAt + STEP_DURATIONS.logoFadeIn + STEP_DURATIONS.logoHold;

        timersRef.current.push(window.setTimeout(() => {
          if (!cancelled) setShopOpacity(1);
        }, shopFadeInAt));

        timersRef.current.push(window.setTimeout(() => {
          if (!cancelled) setShopOpacity(0);
        }, shopFadeOutAt));

        const shopFullyOutAt = shopFadeOutAt + STEP_DURATIONS.logoFadeOut;

        if (puffyOk) {
          const puffyFadeInAt = Math.max(
            shopFadeInAt + STEP_DURATIONS.logoFadeIn,
            shopFadeOutAt - CROSSFADE_MS
          );
          const puffyFadeOutAt = puffyFadeInAt + STEP_DURATIONS.puffyFadeIn + STEP_DURATIONS.puffyHold;

          timersRef.current.push(window.setTimeout(() => {
            if (!cancelled) setPuffyOpacity(1);
          }, puffyFadeInAt));

          timersRef.current.push(window.setTimeout(() => {
            if (!cancelled) setPuffyOpacity(0);
          }, puffyFadeOutAt));

          t = puffyFadeOutAt + STEP_DURATIONS.puffyFadeOut;
        } else {
          t = shopFullyOutAt;
        }
      } else if (puffyOk) {
        timersRef.current.push(window.setTimeout(() => {
          if (!cancelled) setPuffyOpacity(1);
        }, t));
        t += STEP_DURATIONS.puffyFadeIn + STEP_DURATIONS.puffyHold;

        timersRef.current.push(window.setTimeout(() => {
          if (!cancelled) setPuffyOpacity(0);
        }, t));
        t += STEP_DURATIONS.puffyFadeOut;
      }

      timersRef.current.push(window.setTimeout(() => {
        if (!cancelled) setBgVisible(false);
      }, t));

      timersRef.current.push(window.setTimeout(() => {
        if (cancelled) return;
        setMounted(false);
        setShopOpacity(0);
        setPuffyOpacity(0);
        if (typeof onFinishRef.current === "function") onFinishRef.current();
      }, t + STEP_DURATIONS.appFadeOut));
    });

    return () => {
      cancelled = true;
      clearTimers();
    };
  }, [visible]); // onFinish は ref 経由で参照するため依存配列から除外

  useEffect(() => {
    return () => clearTimers();
  }, []);

  if (!mounted) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background,
        padding: 24,
        pointerEvents: "none",
        opacity: bgVisible ? 1 : 0,
        transition: `opacity ${STEP_DURATIONS.appFadeOut}ms ${EASE_SOFT}`,
      }}
    >
      <div
        style={{
          position: "relative",
          width: `min(37vw, ${maxLogoWidth}px)`,
          maxWidth: "100%",
          display: "grid",
          placeItems: "center",
        }}
      >
        {shopReady ? (
          <img
            src={SHOP_LOGO}
            alt=""
            style={{
              position: "absolute",
              inset: 0,
              margin: "auto",
              width: "100%",
              height: "auto",
              objectFit: "contain",
              display: "block",
              opacity: shopOpacity,
              transform: shopOpacity ? "translate3d(0,0,0) scale(1)" : "translate3d(0,6px,0) scale(0.992)",
              transition: [
                `opacity ${shopOpacity ? STEP_DURATIONS.logoFadeIn : STEP_DURATIONS.logoFadeOut}ms ${EASE_SOFT}`,
                `transform ${shopOpacity ? STEP_DURATIONS.logoFadeIn : STEP_DURATIONS.logoFadeOut}ms ${EASE_SOFT}`,
              ].join(", "),
              willChange: "opacity, transform",
              backfaceVisibility: "hidden",
              zIndex: 1,
            }}
          />
        ) : null}

        {puffyReady && currentPuffy ? (
          <img
            src={currentPuffy}
            alt=""
            style={{
              position: "relative",
              width: "100%",
              height: "auto",
              objectFit: "contain",
              display: "block",
              opacity: puffyOpacity,
              transform: puffyOpacity ? "translate3d(0,0,0) scale(1)" : "translate3d(0,8px,0) scale(0.988)",
              transition: [
                `opacity ${puffyOpacity ? STEP_DURATIONS.puffyFadeIn : STEP_DURATIONS.puffyFadeOut}ms ${EASE_SOFT}`,
                `transform ${puffyOpacity ? STEP_DURATIONS.puffyFadeIn : STEP_DURATIONS.puffyFadeOut}ms ${EASE_SOFT}`,
              ].join(", "),
              willChange: "opacity, transform",
              backfaceVisibility: "hidden",
              zIndex: 2,
            }}
          />
        ) : null}
      </div>
    </div>
  );
}

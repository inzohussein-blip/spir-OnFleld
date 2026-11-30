import { useState } from 'react';
import { Image, type ImageSourcePropType, type LayoutChangeEvent, View } from 'react-native';

/**
 * صورة تغطي العنصر اللي داخله كله (مثل cover) — نحسب القص بأنفسنا:
 * نقيس المكان، ونرسم الصورة بأبعاد ثابتة بنفس نسبتها، ونوسّطها حول نقطة التركيز.
 * هيچ تطلع نفسها بالأندرويد والآيفون والمتصفح (resizeMode="cover" ويّا الحواف كان يقرّب ويقص غلط بالأندرويد).
 * focusX / focusY: من 0 لـ 1 — أي جزء من الصورة يبقى ظاهر لما تنقص (0.5 = الوسط).
 */
export function CoverPhoto({ source, size, focusX = 0.5, focusY = 0.5 }: { source: ImageSourcePropType; /** أبعاد ملف الصورة [عرض، طول] — المتصفح ما يكدر يقراها */ size: [number, number]; focusX?: number; focusY?: number }) {
  const [box, setBox] = useState<{ w: number; h: number } | null>(null);
  const [iw, ih] = size;
  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (!box || Math.abs(box.w - width) > 0.5 || Math.abs(box.h - height) > 0.5) setBox({ w: width, h: height });
  };
  let img = null;
  if (box && box.w > 0 && box.h > 0) {
    const scale = Math.max(box.w / iw, box.h / ih);
    const w = iw * scale;
    const h = ih * scale;
    const left = -Math.max(0, Math.min(w - box.w, (w - box.w) * focusX));
    const top = -Math.max(0, Math.min(h - box.h, (h - box.h) * focusY));
    img = <Image source={source} resizeMode="stretch" style={{ position: 'absolute', left, top, width: w, height: h }} accessibilityIgnoresInvertColors />;
  }
  return (
    // الطبقة نفسها ثابتة من اليسار حتى الحساب ما يتقلب بالعربي
    <View pointerEvents="none" onLayout={onLayout} style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, overflow: 'hidden', direction: 'ltr' }}>
      {img}
    </View>
  );
}

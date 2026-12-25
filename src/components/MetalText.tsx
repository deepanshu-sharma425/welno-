import { useId } from 'react';
import Svg, { Defs, LinearGradient, Stop, Text } from 'react-native-svg';
import { View } from 'react-native';
import { useTheme } from '@/theme';

/** A large centred title that fades like brushed metal. Only for dark panels. */
export function MetalText({ children, size = 52 }: { children: string; size?: number }) {
  const { fonts } = useTheme();
  const id = useId().replace(/[^\w]/g, '');
  return (
    <View accessible accessibilityRole="header" accessibilityLabel={children} style={{ alignSelf: 'stretch' }}>
      <Svg width="100%" height={size * 1.2}>
        <Defs>
          <LinearGradient id={id} x1="0" y1="0" x2="1" y2="0.4">
            <Stop offset="0" stopColor="#8E8E8E" />
            <Stop offset="0.35" stopColor="#FFFFFF" />
            <Stop offset="0.7" stopColor="#A6A6A6" />
            <Stop offset="1" stopColor="#6E6E6E" />
          </LinearGradient>
        </Defs>
        <Text x="50%" y={size * 0.92} textAnchor="middle" fontFamily={fonts.title} fontSize={size} letterSpacing={-1} fill={`url(#${id})`}>{children}</Text>
      </Svg>
    </View>
  );
}

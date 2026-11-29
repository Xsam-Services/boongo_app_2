import React from 'react';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import { useTranslation } from 'react-i18next';
import useColors from '../hooks/useColors';

// Badge « compte certifié », à placer à côté d'un nom.
export default function VerifiedBadge({ size = 16, color, style }) {
  const COLORS = useColors();
  const { t } = useTranslation();
  return (
    <Icon
      name="check-decagram"
      size={size}
      color={color || COLORS.primary}
      style={style}
      accessible
      accessibilityRole="image"
      accessibilityLabel={t('certification.badge')}
    />
  );
}

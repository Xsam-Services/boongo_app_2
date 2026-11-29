import React, { useCallback, useContext, useEffect, useState } from 'react';
import { ActivityIndicator, RefreshControl, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';
import Icon from '@expo/vector-icons/MaterialCommunityIcons';
import axios from 'axios';
import { AuthContext } from '../contexts/AuthContext';
import { API } from '../tools/constants';
import HeaderComponent from './header';
import useColors from '../hooks/useColors';
import VerifiedBadge from '../components/verified_badge';
import { formatPaymentAmount } from '../utils/payment';
import { ENDING_SOON_DAYS, validPlans } from '../utils/certification';

// Certification du compte : statut, jours restants et packs payants.
export default function CertificationScreen() {
  const COLORS = useColors();
  const { t } = useTranslation();
  const navigation = useNavigation();
  const { userInfo } = useContext(AuthContext);
  const [plans, setPlans] = useState(null);
  const [certified, setCertified] = useState(null);
  const [days, setDays] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const headers = { Authorization: `Bearer ${userInfo?.api_token}`, Accept: 'application/json' };
    const [pricing, status] = await Promise.allSettled([
      axios.get(`${API.boongo_url}/user/premium/pricing`, { headers: { Accept: 'application/json' } }),
      axios.get(`${API.boongo_url}/user/${userInfo?.id}/premium`, { headers }),
    ]);
    setPlans(pricing.status === 'fulfilled' ? validPlans(pricing.value.data?.data) : []);
    const isPremium = status.status === 'fulfilled' ? status.value.data?.data?.is_premium === true : null;
    setCertified(isPremium);
    if (isPremium) {
      try {
        const res = await axios.get(`${API.boongo_url}/user/${userInfo?.id}/premium/days-remaining`, { headers });
        const value = Number(res.data?.data?.days_remaining);
        setDays(Number.isFinite(value) ? Math.max(0, value) : null);
      } catch {
        setDays(null);
      }
    } else setDays(null);
    setLoading(false);
  }, [userInfo?.api_token, userInfo?.id]);

  useEffect(() => { load(); }, [load]);

  const soon = days !== null && days <= ENDING_SOON_DAYS;
  const choose = plan => navigation.navigate('MobileSubscribe', {
    amount: Number(plan.price),
    currency: plan.currency,
    // La durée du pack (« duration ») est envoyée comme « months ».
    target: { kind: 'certification', id: Number(plan.duration) },
  });

  return (
    <SafeAreaView edges={['top', 'bottom']} style={[styles.screen, { backgroundColor: COLORS.light }]}>
      <HeaderComponent title={t('certification.title')} hideSearch />
      <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={false} onRefresh={load} />}>
        <Text style={[styles.lead, { color: COLORS.dark }]}>{t('certification.lead')}</Text>

        {loading ? <ActivityIndicator color={COLORS.primary} style={styles.loader} /> : (
          <>
            <View style={[styles.status, { backgroundColor: COLORS.light_primary }]}>
              {certified ? <VerifiedBadge size={22} /> : <Icon name="shield-outline" size={22} color={COLORS.primary} />}
              <View style={styles.statusCopy}>
                <Text style={[styles.statusTitle, { color: COLORS.black }]}>
                  {certified === null ? t('certification.status_error') : certified ? t('certification.certified') : t('certification.not_certified')}
                </Text>
                {certified && days !== null ? <Text style={[styles.statusText, { color: COLORS.dark }]}>{t('certification.remaining', { count: days })}</Text> : null}
                {soon ? <Text style={[styles.statusText, { color: COLORS.dark }]}>{t('certification.ending_soon')}</Text> : null}
              </View>
            </View>

            {plans?.length ? plans.map(plan => (
              <View key={plan.pricing_id} style={[styles.plan, { backgroundColor: COLORS.white, borderColor: COLORS.light_secondary }]}>
                <View style={styles.planCopy}>
                  <Text style={[styles.planName, { color: COLORS.black }]}>{plan.name}</Text>
                  <Text style={[styles.planMeta, { color: COLORS.dark }]}>{t('certification.months', { count: Number(plan.duration) })}</Text>
                </View>
                <Text style={[styles.planPrice, { color: COLORS.black }]}>{formatPaymentAmount(plan.price, plan.currency)}</Text>
                <TouchableOpacity onPress={() => choose(plan)} style={[styles.button, { backgroundColor: COLORS.primary }]}>
                  <Text style={styles.buttonText}>{certified ? t('certification.extend') : t('certification.choose')}</Text>
                </TouchableOpacity>
              </View>
            )) : <Text style={[styles.empty, { color: COLORS.danger, backgroundColor: COLORS.light_danger }]}>{t('certification.unavailable')}</Text>}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 }, content: { padding: 18, paddingBottom: 32, gap: 14 }, lead: { fontSize: 15, lineHeight: 21 }, loader: { marginTop: 24 },
  status: { alignItems: 'center', borderRadius: 18, flexDirection: 'row', gap: 12, padding: 14 }, statusCopy: { flex: 1 }, statusTitle: { fontSize: 15, fontWeight: '800' }, statusText: { fontSize: 13, marginTop: 3 },
  plan: { borderRadius: 20, borderWidth: 1, gap: 10, padding: 16 }, planCopy: { gap: 3 }, planName: { fontSize: 17, fontWeight: '800' }, planMeta: { fontSize: 13, fontWeight: '600' }, planPrice: { fontSize: 22, fontWeight: '900' },
  button: { alignItems: 'center', borderRadius: 16, justifyContent: 'center', minHeight: 50 }, buttonText: { color: '#fff', fontSize: 15, fontWeight: '800' },
  empty: { borderRadius: 13, fontSize: 13, fontWeight: '600', padding: 12 },
});

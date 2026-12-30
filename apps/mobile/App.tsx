import { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

const API_URL = process.env.EXPO_PUBLIC_API_URL || 'http://127.0.0.1:8000';

export default function App() {
  const [status, setStatus] = useState<'checking' | 'healthy' | 'degraded'>('checking');

  useEffect(() => {
    fetch(`${API_URL}/api/v1/health`)
      .then((response) => setStatus(response.ok ? 'healthy' : 'degraded'))
      .catch(() => setStatus('degraded'));
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <View style={styles.brandMark}><Text style={styles.brandMarkText}>+</Text></View>
          <View>
            <Text style={styles.brand}>BLOODLINK</Text>
            <Text style={styles.status}>{status === 'healthy' ? 'API connected' : status === 'degraded' ? 'API unavailable' : 'Checking API...'}</Text>
          </View>
        </View>

        <Text style={styles.kicker}>MONDAY, DECEMBER 30</Text>
        <Text style={styles.title}>Good morning, Alex</Text>
        <Text style={styles.subtitle}>Your blood donation network</Text>

        <View style={styles.stats}>
          <Stat value="1,248" label="Available donors" />
          <Stat value="36" label="Active requests" />
          <Stat value="86" label="Verified institutions" />
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Nearby requests</Text>
          <TouchableOpacity><Text style={styles.link}>View all</Text></TouchableOpacity>
        </View>

        <RequestCard blood="A+" hospital="City General Hospital" detail="Central District · 3 units" />
        <RequestCard blood="O-" hospital="Hope Medical Center" detail="Westside · 2 units" />
        <RequestCard blood="B+" hospital="Regional Blood Care" detail="North Avenue · 4 units" />

        <View style={styles.safety}>
          <Text style={styles.safetyTitle}>Safety reminder</Text>
          <Text style={styles.safetyText}>BLOODLINK does not determine medical eligibility or compatibility. Qualified professionals make those decisions.</Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ value, label }: { value: string; label: string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

function RequestCard({ blood, hospital, detail }: { blood: string; hospital: string; detail: string }) {
  return (
    <TouchableOpacity style={styles.request}>
      <View style={styles.blood}><Text style={styles.bloodText}>{blood}</Text></View>
      <View style={styles.requestText}><Text style={styles.hospital}>{hospital}</Text><Text style={styles.detail}>{detail}</Text></View>
      <Text style={styles.chevron}>›</Text>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#F7F8FA' },
  scroll: { padding: 18 },
  header: { height: 54, flexDirection: 'row', alignItems: 'center', gap: 10 },
  brandMark: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center', borderRadius: 10, backgroundColor: '#B42332' },
  brandMarkText: { color: '#fff', fontSize: 24, fontWeight: '800' },
  brand: { color: '#243448', fontSize: 16, fontWeight: '800' },
  status: { marginTop: 2, color: '#24A148', fontSize: 10 },
  kicker: { marginTop: 18, color: '#98A0AA', fontSize: 9, fontWeight: '700', letterSpacing: 1 },
  title: { marginTop: 5, color: '#243448', fontSize: 25, fontWeight: '800' },
  subtitle: { marginTop: 4, color: '#7A8493', fontSize: 13 },
  stats: { flexDirection: 'row', gap: 8, marginTop: 20 },
  stat: { flex: 1, minHeight: 92, justifyContent: 'center', padding: 10, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8EAEE' },
  statValue: { color: '#243448', fontSize: 18, fontWeight: '800' },
  statLabel: { marginTop: 5, color: '#7A8493', fontSize: 9 },
  sectionHeader: { marginTop: 24, marginBottom: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { color: '#243448', fontSize: 16, fontWeight: '800' },
  link: { color: '#B42332', fontSize: 12, fontWeight: '700' },
  request: { minHeight: 72, flexDirection: 'row', alignItems: 'center', marginBottom: 8, padding: 10, borderRadius: 10, backgroundColor: '#fff', borderWidth: 1, borderColor: '#E8EAEE' },
  blood: { width: 46, height: 46, alignItems: 'center', justifyContent: 'center', borderRadius: 8, backgroundColor: '#FFF0F1' },
  bloodText: { color: '#B42332', fontSize: 15, fontWeight: '800' },
  requestText: { flex: 1, marginLeft: 12 },
  hospital: { color: '#243448', fontSize: 13, fontWeight: '700' },
  detail: { marginTop: 5, color: '#8B94A1', fontSize: 10 },
  chevron: { color: '#98A0AA', fontSize: 24 },
  safety: { marginTop: 10, padding: 14, borderRadius: 10, borderWidth: 1, borderColor: '#DFE9E2', backgroundColor: '#F8FCF9' },
  safetyTitle: { color: '#243448', fontSize: 12, fontWeight: '800' },
  safetyText: { marginTop: 5, color: '#788477', fontSize: 10, lineHeight: 16 },
});

import React, { useState } from 'react';
import {
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { useTheme } from '@/theme/ThemeContext';
import { AppearancePreference, FONTS, RADII } from '@/theme/tokens';
import { useAppState } from '@/store/AppContext';
import { formatHeight, formatWeight, getInitials } from '@/store/seedData';
import { ScreenHeader } from '@/components/ui/ScreenHeader';
import { Card } from '@/components/ui/Card';
import { Icon, IconName } from '@/components/ui/Icons';
import { usePullToRefresh } from '@/hooks/usePullToRefresh';

type ActiveModal = null | 'profile' | 'body' | 'dietary' | 'appearance' | 'password';

const DIETARY_OPTIONS = ['Vegetarian', 'Vegan', 'Halal', 'High Protein', 'Gluten-Free'];
const ALLERGY_OPTIONS = ['Peanuts', 'Tree Nuts', 'Dairy', 'Shellfish', 'Soy', 'Eggs'];

export default function MoreScreen() {
  const { colors, mode, preference, setPreference } = useTheme();
  const { state, plan, updateProfile, signOut, resetAllData } = useAppState();
  const { refreshControl } = usePullToRefresh();
  const router = useRouter();

  const [modal, setModal] = useState<ActiveModal>(null);

  // Draft fields
  const [draftName, setDraftName] = useState(state.profile.fullName);
  const [draftEmail, setDraftEmail] = useState(state.profile.email);
  const [draftWeight, setDraftWeight] = useState(String(state.profile.currentWeightLb));
  const [draftGoalWeight, setDraftGoalWeight] = useState(String(state.profile.goalWeightLb));
  const [draftHeightIn, setDraftHeightIn] = useState(String(state.profile.heightInches));

  const { profile } = state;

  const appearanceLabel =
    preference === 'system' ? 'System' : preference === 'dark' ? 'Dark' : 'Light';

  const dietarySummary =
    [...profile.dietaryTags, ...profile.allergies].join(' · ') || 'None set';

  const bodySummary = `${formatHeight(profile.heightInches, profile.units)} · ${formatWeight(
    profile.currentWeightLb,
    profile.units
  )}`;

  const openModal = (which: ActiveModal) => {
    setDraftName(profile.fullName);
    setDraftEmail(profile.email);
    setDraftWeight(String(profile.currentWeightLb));
    setDraftGoalWeight(String(profile.goalWeightLb));
    setDraftHeightIn(String(profile.heightInches));
    setModal(which);
  };

  const handleToggleUnits = () => {
    updateProfile({ units: profile.units === 'imperial' ? 'metric' : 'imperial' });
  };

  const handleExport = () => {
    const totalEntries = state.logDays.reduce((acc, d) => acc + d.items.length, 0);
    Alert.alert(
      'Data Export Ready',
      `Prepared JSON export for ${profile.fullName} (${totalEntries} food log entries, target ${plan.target} kcal/day).`
    );
  };

  const handleDeleteAccount = () => {
    Alert.alert(
      'Delete account?',
      'This clears your local profile, food logs, and strategy settings and returns to onboarding.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            resetAllData();
            router.replace('/login');
          },
        },
      ]
    );
  };

  const handleSignOut = () => {
    signOut();
    router.replace('/login');
  };

  const renderRow = ({
    icon,
    label,
    sub,
    onPress,
    right,
    isFirst,
  }: {
    icon: IconName;
    label: string;
    sub?: string;
    onPress?: () => void;
    right?: React.ReactNode;
    isFirst?: boolean;
  }) => (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [
        styles.srow,
        !isFirst && { borderTopWidth: 1, borderTopColor: colors.line },
        onPress && {
          backgroundColor: pressed
            ? colors.brandSoft
            : hovered
              ? colors.raised
              : 'transparent',
        },
      ]}
    >
      <View style={[styles.ibadge, { backgroundColor: colors.brandSoft }]}>
        <Icon name={icon} size={17} color={colors.brandText} />
      </View>
      <View style={styles.rowLbl}>
        <Text style={[styles.rowTitle, { color: colors.ink }]}>{label}</Text>
        {sub ? <Text style={[styles.rowSub, { color: colors.muted }]}>{sub}</Text> : null}
      </View>
      {right ?? <Icon name="chevronRight" size={18} color={colors.muted} />}
    </Pressable>
  );

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]} edges={['top']}>
      <ScrollView
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={refreshControl}
      >
        <ScreenHeader eyebrow="Account" title="More" />

        <View style={styles.body}>
          <Card style={styles.profileCard}>
            <View style={[styles.avatar, { backgroundColor: colors.sunken }]}>
              <Text style={[styles.avatarText, { color: colors.ink }]}>
                {getInitials(profile.fullName)}
              </Text>
            </View>
            <View style={styles.profileInfo}>
              <Text style={[styles.welcome, { color: colors.muted }]}>Welcome</Text>
              <Text style={[styles.profileName, { color: colors.ink }]}>{profile.fullName}</Text>
            </View>
            <Pressable
              onPress={() => openModal('profile')}
              accessibilityLabel="Edit profile"
              style={[
                styles.iconBtn,
                { backgroundColor: colors.surface, borderColor: colors.lineStrong },
              ]}
            >
              <Icon name="chevronRight" size={18} color={colors.ink} />
            </Pressable>
          </Card>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>PROGRAM</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'strategy',
                label: 'Goal & strategy',
                sub: plan.goalChip.replace('Goal: ', ''),
                onPress: () => router.navigate('/(tabs)/strategy'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'target',
                label: 'Body stats',
                sub: bodySummary,
                onPress: () => openModal('body'),
              })}
              {renderRow({
                icon: 'list',
                label: 'Dietary & allergies',
                sub: dietarySummary,
                onPress: () => openModal('dietary'),
              })}
            </View>
          </View>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>PREFERENCES</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'sun',
                label: 'Appearance',
                sub: appearanceLabel,
                onPress: () => openModal('appearance'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'bell',
                label: 'Meal reminders',
                right: (
                  <Switch
                    value={profile.mealReminders}
                    onValueChange={(v) => updateProfile({ mealReminders: v })}
                    trackColor={{ false: colors.track, true: colors.brand }}
                    thumbColor="#FFFFFF"
                  />
                ),
              })}
              {renderRow({
                icon: 'units',
                label: 'Units',
                sub: profile.units === 'imperial' ? 'lb / in' : 'kg / cm',
                onPress: handleToggleUnits,
              })}
            </View>
          </View>

          <View style={styles.group}>
            <Text style={[styles.grpTitle, { color: colors.muted }]}>ACCOUNT</Text>
            <View
              style={[
                styles.slist,
                {
                  backgroundColor: colors.surface,
                  borderColor: mode === 'light' ? colors.line : 'transparent',
                  borderWidth: mode === 'light' ? 1 : 0,
                },
              ]}
            >
              {renderRow({
                icon: 'mail',
                label: 'Email',
                sub: profile.email,
                onPress: () => openModal('profile'),
                isFirst: true,
              })}
              {renderRow({
                icon: 'lock',
                label: 'Password',
                onPress: () => openModal('password'),
              })}
              {renderRow({
                icon: 'exportData',
                label: 'Export my data',
                onPress: handleExport,
              })}
              {renderRow({
                icon: 'dashboard',
                label: 'Dev UI Kit',
                sub: 'Numbered component catalog (/dev)',
                onPress: () => router.push('/dev'),
              })}
            </View>
          </View>

          <View style={styles.footerBtns}>
            <Pressable
              onPress={handleDeleteAccount}
              style={({ pressed }) => [
                styles.dangerBtn,
                {
                  borderColor: colors.lineStrong,
                  backgroundColor: pressed ? colors.badSoft : 'transparent',
                },
              ]}
            >
              <Text style={[styles.dangerBtnText, { color: colors.bad }]}>Delete account</Text>
            </Pressable>
            <Pressable
              onPress={handleSignOut}
              style={({ pressed }) => [
                styles.solidBtn,
                { backgroundColor: colors.brand, opacity: pressed ? 0.88 : 1 },
              ]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Sign out</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Profile Modal */}
      <Modal
        visible={modal === 'profile'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Edit profile</Text>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>Full name</Text>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>TAMU email</Text>
              <TextInput
                value={draftEmail}
                onChangeText={setDraftEmail}
                autoCapitalize="none"
                keyboardType="email-address"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <Pressable
              onPress={() => {
                updateProfile({
                  fullName: draftName.trim() || profile.fullName,
                  email: draftEmail.trim() || profile.email,
                });
                setModal(null);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Save</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Body Stats Modal */}
      <Modal
        visible={modal === 'body'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Body stats</Text>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>Height (inches)</Text>
              <TextInput
                value={draftHeightIn}
                onChangeText={setDraftHeightIn}
                keyboardType="number-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>Current weight (lb)</Text>
              <TextInput
                value={draftWeight}
                onChangeText={setDraftWeight}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <View style={styles.field}>
              <Text style={[styles.fieldLbl, { color: colors.muted }]}>Goal weight (lb)</Text>
              <TextInput
                value={draftGoalWeight}
                onChangeText={setDraftGoalWeight}
                keyboardType="decimal-pad"
                style={[
                  styles.input,
                  { backgroundColor: colors.raised, borderColor: colors.lineStrong, color: colors.ink },
                ]}
              />
            </View>
            <Pressable
              onPress={() => {
                updateProfile({
                  heightInches: parseInt(draftHeightIn, 10) || profile.heightInches,
                  currentWeightLb: parseFloat(draftWeight) || profile.currentWeightLb,
                  goalWeightLb: parseFloat(draftGoalWeight) || profile.goalWeightLb,
                });
                setModal(null);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Save stats</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Dietary Modal */}
      <Modal
        visible={modal === 'dietary'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Dietary &amp; allergies</Text>
            <Text style={[styles.fieldLbl, { color: colors.muted, marginBottom: 8 }]}>
              Dietary preferences
            </Text>
            <View style={styles.chips}>
              {DIETARY_OPTIONS.map((tag) => {
                const on = profile.dietaryTags.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() =>
                      updateProfile({
                        dietaryTags: on
                          ? profile.dietaryTags.filter((t) => t !== tag)
                          : [...profile.dietaryTags, tag],
                      })
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? colors.brand : colors.raised,
                        borderColor: on ? colors.brand : colors.lineStrong,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: on ? colors.brandInk : colors.ink }]}>
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.fieldLbl, { color: colors.muted, marginTop: 16, marginBottom: 8 }]}>
              Allergies
            </Text>
            <View style={styles.chips}>
              {ALLERGY_OPTIONS.map((tag) => {
                const on = profile.allergies.includes(tag);
                return (
                  <Pressable
                    key={tag}
                    onPress={() =>
                      updateProfile({
                        allergies: on
                          ? profile.allergies.filter((t) => t !== tag)
                          : [...profile.allergies, tag],
                      })
                    }
                    style={[
                      styles.chip,
                      {
                        backgroundColor: on ? colors.brand : colors.raised,
                        borderColor: on ? colors.brand : colors.lineStrong,
                      },
                    ]}
                  >
                    <Text style={[styles.chipText, { color: on ? colors.brandInk : colors.ink }]}>
                      {tag}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              onPress={() => setModal(null)}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand, marginTop: 20 }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Done</Text>
            </Pressable>
          </View>
        </View>
      </Modal>

      {/* Appearance Modal */}
      <Modal
        visible={modal === 'appearance'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Appearance</Text>
            {(
              [
                { id: 'system', label: 'System', sub: 'Match iOS appearance' },
                { id: 'light', label: 'Light', sub: 'Sheet & Biro with TAMU maroon' },
                { id: 'dark', label: 'Dark', sub: 'Neutral near-black with warm crimson' },
              ] as { id: AppearancePreference; label: string; sub: string }[]
            ).map((opt) => {
              const on = preference === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setPreference(opt.id);
                    setModal(null);
                  }}
                  style={[
                    styles.themeOpt,
                    {
                      backgroundColor: on ? colors.brandSoft : colors.raised,
                      borderColor: on ? colors.brandText : colors.lineStrong,
                    },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.rowTitle, { color: colors.ink }]}>{opt.label}</Text>
                    <Text style={[styles.rowSub, { color: colors.muted }]}>{opt.sub}</Text>
                  </View>
                  <View
                    style={[
                      styles.radio,
                      { borderColor: on ? colors.brandText : colors.lineStrong },
                    ]}
                  >
                    {on ? (
                      <View style={[styles.radioDot, { backgroundColor: colors.brandText }]} />
                    ) : null}
                  </View>
                </Pressable>
              );
            })}
          </View>
        </View>
      </Modal>

      {/* Password Modal */}
      <Modal
        visible={modal === 'password'}
        transparent
        animationType="slide"
        onRequestClose={() => setModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <Pressable style={StyleSheet.absoluteFill} onPress={() => setModal(null)} />
          <View style={[styles.sheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.grab, { backgroundColor: colors.lineStrong }]} />
            <Text style={[styles.sheetTitle, { color: colors.ink }]}>Change password</Text>
            <Text style={[styles.rowSub, { color: colors.muted, marginBottom: 16 }]}>
              Signed in with {profile.email}. Send a password reset link to update your credentials.
            </Text>
            <Pressable
              onPress={() => {
                setModal(null);
                Alert.alert('Reset link sent', `Check ${profile.email} to reset your password.`);
              }}
              style={[styles.modalSaveBtn, { backgroundColor: colors.brand }]}
            >
              <Text style={[styles.solidBtnText, { color: colors.brandInk }]}>Send reset email</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  scrollContent: {
    paddingBottom: 32,
  },
  body: {
    paddingHorizontal: 14,
    paddingTop: 8,
    gap: 18,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontFamily: FONTS.semiBold,
    fontSize: 14,
  },
  profileInfo: {
    flex: 1,
  },
  welcome: {
    fontFamily: FONTS.regular,
    fontSize: 11.5,
  },
  profileName: {
    fontFamily: FONTS.bold,
    fontSize: 15,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  group: {
    gap: 8,
  },
  grpTitle: {
    fontFamily: FONTS.semiBold,
    fontSize: 12.5,
    letterSpacing: 0.5,
    marginHorizontal: 4,
  },
  slist: {
    borderRadius: RADII.lg,
    overflow: 'hidden',
  },
  srow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 60,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  ibadge: {
    width: 32,
    height: 32,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowLbl: {
    flex: 1,
  },
  rowTitle: {
    fontFamily: FONTS.medium,
    fontSize: 15,
  },
  rowSub: {
    fontFamily: FONTS.regular,
    fontSize: 12.5,
    marginTop: 1,
  },
  footerBtns: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  dangerBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  solidBtn: {
    flex: 1,
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  solidBtnText: {
    fontFamily: FONTS.semiBold,
    fontSize: 15,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    borderTopLeftRadius: RADII.xl,
    borderTopRightRadius: RADII.xl,
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 28,
  },
  grab: {
    width: 40,
    height: 5,
    borderRadius: 3,
    alignSelf: 'center',
    marginBottom: 14,
  },
  sheetTitle: {
    fontFamily: FONTS.bold,
    fontSize: 20,
    marginBottom: 14,
  },
  field: {
    gap: 6,
    marginBottom: 14,
  },
  fieldLbl: {
    fontFamily: FONTS.medium,
    fontSize: 13,
  },
  input: {
    minHeight: 48,
    borderRadius: RADII.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    fontFamily: FONTS.regular,
    fontSize: 15,
  },
  modalSaveBtn: {
    minHeight: 48,
    borderRadius: RADII.pill,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 6,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: RADII.pill,
    borderWidth: 1,
    justifyContent: 'center',
  },
  chipText: {
    fontFamily: FONTS.medium,
    fontSize: 13.5,
  },
  themeOpt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: RADII.md,
    borderWidth: 1.5,
    marginBottom: 10,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: {
    width: 11,
    height: 11,
    borderRadius: 5.5,
  },
});

import React, { useState, useEffect, useRef } from 'react';
import {
  View,
  Text,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  TextInput,
  RefreshControl,
  TouchableOpacity,
  Image,
  Modal,
  Alert,
  Linking,
  Dimensions,
  FlatList,
  Share,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Colors, Spacing, Radius, Shadow, Typography, Fonts } from '../../theme';
import { useAuthStore } from '../../state/authStore';
import { fetchSchoolEvents, type SchoolEventItem } from '../../api/studentPortal';
import type { AppScreenProps } from '../../navigation/types';
import type { ParsedAttachment } from '../../utils/attachmentUtils';
import { saveImageToGallery } from '../../utils/mediaSaveUtils';
import { ModuleHeader } from '../../components/ModuleHeader';
import { recentFirst } from '../../utils/recentFirst';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function getEventImages(item: SchoolEventItem): ParsedAttachment[] {
  const images: ParsedAttachment[] = [];
  const seenUrls = new Set<string>();

  if (item.ParsedAttachments && item.ParsedAttachments.length > 0) {
    item.ParsedAttachments.forEach((att, idx) => {
      if (att.type === 'image' && att.url && !seenUrls.has(att.url)) {
        seenUrls.add(att.url);
        images.push({
          ...att,
          name: att.name || `Photo ${idx + 1}`,
        });
      }
    });
  }

  if (item.PhotoPath && !seenUrls.has(item.PhotoPath)) {
    seenUrls.add(item.PhotoPath);
    images.unshift({
      url: item.PhotoPath,
      name: `${item.EventTitle || 'Event'}_Cover`,
      type: 'image',
    });
  }

  return images;
}

function getEventDocs(item: SchoolEventItem): ParsedAttachment[] {
  if (!item.ParsedAttachments) return [];
  return item.ParsedAttachments.filter((att) => att.type !== 'image');
}

// ─── COMPONENT ───────────────────────────────────────────────────────────────

export function StudentEventsScreen(props: AppScreenProps<'StudentEvents'>) {
  const { user } = useAuthStore();
  const [events, setEvents] = useState<SchoolEventItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Event Details Modal
  const [detailsModalVisible, setDetailsModalVisible] = useState(false);
  const [selectedEvent, setSelectedEvent] = useState<SchoolEventItem | null>(null);

  // Full Screen Image Gallery Modal
  const [galleryModalVisible, setGalleryModalVisible] = useState(false);
  const [galleryImages, setGalleryImages] = useState<ParsedAttachment[]>([]);
  const [activeGalleryIndex, setActiveGalleryIndex] = useState(0);
  const [galleryEventTitle, setGalleryEventTitle] = useState('');
  const galleryListRef = useRef<FlatList>(null);

  // Image saving state & toast
  const [savingImage, setSavingImage] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = (message: string) => {
    if (toastTimerRef.current) {
      clearTimeout(toastTimerRef.current);
    }
    setToastMessage(message);
    toastTimerRef.current = setTimeout(() => {
      setToastMessage(null);
    }, 2800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadEvents = async () => {
    if (!user) return;
    try {
      setLoading(true);
      const list = await fetchSchoolEvents(
        user.school_id,
        user.academic_year_id ?? '0'
      );
      setEvents(list);
    } catch (e) {
      console.error('Failed to load events:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    setEvents([]);
    loadEvents();
  }, [user?.school_id, user?.academic_year_id]);

  const onRefresh = () => {
    setRefreshing(true);
    loadEvents();
  };

  // Open Event Details Modal
  const handleOpenEventDetails = (item: SchoolEventItem) => {
    setSelectedEvent(item);
    setDetailsModalVisible(true);
  };

  // Open Full-Screen Image Gallery
  const handleOpenGallery = (images: ParsedAttachment[], initialIndex = 0, eventTitle = '') => {
    if (!images || images.length === 0) return;
    setGalleryImages(images);
    setActiveGalleryIndex(initialIndex);
    setGalleryEventTitle(eventTitle);
    setGalleryModalVisible(true);

    // Scroll to initial index after modal opens
    setTimeout(() => {
      galleryListRef.current?.scrollToIndex({ index: initialIndex, animated: false });
    }, 50);
  };

  // Share current image
  const handleShareImage = async (url: string, title?: string) => {
    try {
      await Share.share({
        message: `${title || 'School Event'}\n${url}`,
        url: url,
      });
    } catch (_) {}
  };

  // Direct image download and save to device Gallery / Photos (No browser involvement)
  const handleSaveImageToGallery = async (url?: string, fileName?: string) => {
    const targetUrl = url || galleryImages[activeGalleryIndex]?.url;
    const targetName = fileName || galleryImages[activeGalleryIndex]?.name || 'event_image';

    if (!targetUrl) {
      Alert.alert('Save Image', 'No image link available to save.');
      return;
    }

    // Prevent duplicate rapid taps while download/saving is in progress
    if (savingImage) return;

    setSavingImage(true);

    try {
      const res = await saveImageToGallery(targetUrl, targetName);
      if (res.success) {
        showToast('Image saved to Gallery');
      } else if (res.error && res.error !== 'Permission denied') {
        Alert.alert(
          'Save Failed',
          'Could not save image to device Gallery. Please check your network connection and try again.'
        );
      }
    } catch (error: any) {
      console.error('Failed to save image to Gallery:', error);
      Alert.alert(
        'Save Failed',
        'Could not save image to device Gallery. Please check your network connection and try again.'
      );
    } finally {
      setSavingImage(false);
    }
  };

  // Open Document (PDF/Doc) attachments in device native viewer
  const handleOpenDoc = async (url?: string) => {
    if (!url) {
      Alert.alert('Download', 'No file link available for this document.');
      return;
    }
    try {
      await Linking.openURL(url);
    } catch (e) {
      Alert.alert('Error', 'Could not open document link on this device.');
    }
  };

  const filteredEvents = recentFirst(events.filter((e) => {
    const q = searchQuery.toLowerCase();
    return (
      (e.EventTitle || '').toLowerCase().includes(q) ||
      (e.Eventdesc || e.Description || '').toLowerCase().includes(q) ||
      (e.EventManagerName || '').toLowerCase().includes(q)
    );
  }), (event) => event.FromDate || event.EventDate);

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ModuleHeader title="School Events" onBackPress={() => props.navigation?.goBack()} />
      {/* Search Header */}
      <View style={styles.headerBox}>
        <View style={styles.searchBar}>
          <Ionicons name="search-outline" size={18} color={Colors.textMuted} />
          <TextInput
            style={styles.searchInput}
            placeholder="Search school events..."
            placeholderTextColor={Colors.textMuted}
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity onPress={() => setSearchQuery('')}>
              <Ionicons name="close-circle" size={18} color={Colors.textMuted} />
            </TouchableOpacity>
          )}
        </View>
      </View>

      {/* Events List */}
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
      >
        {loading ? (
          <View style={styles.emptyState}>
            <ActivityIndicator size="large" color={Colors.primary} />
            <Text style={styles.loadingText}>Fetching school events...</Text>
          </View>
        ) : filteredEvents.length === 0 ? (
          <View style={styles.emptyState}>
            <View style={styles.emptyIconBg}>
              <Ionicons name="calendar-clear-outline" size={42} color={Colors.textMuted} />
            </View>
            <Text style={styles.emptyTitle}>No Events Found</Text>
            <Text style={styles.emptySub}>
              {searchQuery
                ? 'No events match your current search.'
                : 'There are no upcoming events at this time.'}
            </Text>
          </View>
        ) : (
          filteredEvents.map((evt, idx) => {
            const eventImages = getEventImages(evt);
            const eventDocs = getEventDocs(evt);
            const hasImages = eventImages.length > 0;
            const primaryImage = hasImages ? eventImages[0] : null;

            return (
              <TouchableOpacity
                key={evt.EventId || idx}
                style={styles.eventCard}
                activeOpacity={0.92}
                onPress={() => handleOpenEventDetails(evt)}
              >
                {/* Header: Event Type & Date */}
                <View style={styles.cardHeaderRow}>
                  <View style={styles.eventBadge}>
                    <Ionicons name="calendar" size={13} color="#059669" />
                    <Text style={styles.eventBadgeText}>{evt.EventType || 'EVENT'}</Text>
                  </View>
                  <Text style={styles.dateText}>{evt.EventDate || 'TBA'}</Text>
                </View>

                {/* Event Title */}
                <Text style={styles.eventTitle}>{evt.EventTitle}</Text>

                {/* Single Main/Preview Image with Multi-Photo Indicator */}
                {hasImages && primaryImage && (
                  <TouchableOpacity
                    activeOpacity={0.88}
                    style={styles.previewImageContainer}
                    onPress={() => handleOpenGallery(eventImages, 0, evt.EventTitle || 'Event Photos')}
                  >
                    <Image
                      source={{ uri: primaryImage.url }}
                      style={styles.previewImage}
                      resizeMode="cover"
                    />

                    {/* Gradient/Dark Overlay with Photo Count Pill */}
                    {eventImages.length > 1 && (
                      <View style={styles.multiPhotoBadge}>
                        <Ionicons name="images" size={13} color="#FFFFFF" />
                        <Text style={styles.multiPhotoBadgeText}>
                          1 / {eventImages.length} Photos
                        </Text>
                      </View>
                    )}

                    {/* Tap to expand hint */}
                    <View style={styles.expandHintBadge}>
                      <Ionicons name="expand-outline" size={14} color="#FFFFFF" />
                    </View>
                  </TouchableOpacity>
                )}

                {/* Description Snippet */}
                {!!(evt.Eventdesc || evt.Description) && (
                  <Text style={styles.eventDesc} numberOfLines={3}>
                    {evt.Eventdesc || evt.Description}
                  </Text>
                )}

                {/* Document Attachment Indicator if present */}
                {eventDocs.length > 0 && (
                  <View style={styles.docIndicatorRow}>
                    <Ionicons name="document-attach-outline" size={15} color="#3156C5" />
                    <Text style={styles.docIndicatorText}>
                      {eventDocs.length} {eventDocs.length === 1 ? 'document attachment' : 'document attachments'}
                    </Text>
                  </View>
                )}

                {/* Coordinator & View Details Row */}
                <View style={styles.cardFooterRow}>
                  {!!evt.EventManagerName ? (
                    <View style={styles.coordinatorBox}>
                      <Ionicons name="person-circle-outline" size={16} color={Colors.textSecondary} />
                      <Text style={styles.coordinatorText} numberOfLines={1}>
                        Coordinator: <Text style={styles.coordinatorName}>{evt.EventManagerName}</Text>
                      </Text>
                    </View>
                  ) : <View style={{ flex: 1 }} />}

                  <View style={styles.viewDetailsBtn}>
                    <Text style={styles.viewDetailsText}>View Details</Text>
                    <Ionicons name="chevron-forward" size={14} color={Colors.primary} />
                  </View>
                </View>
              </TouchableOpacity>
            );
          })
        )}
      </ScrollView>

      {/* ─── EVENT DETAILS MODAL ─────────────────────────────────────────────────── */}
      <Modal visible={detailsModalVisible} animationType="slide" transparent>
        <View style={styles.detailsModalOverlay}>
          <View style={styles.detailsModalSheet}>
            {/* Sheet Header */}
            <View style={styles.detailsModalHeader}>
              <View style={{ flex: 1 }}>
                <View style={styles.detailsTagRow}>
                  <View style={styles.eventBadge}>
                    <Ionicons name="calendar" size={12} color="#059669" />
                    <Text style={styles.eventBadgeText}>{selectedEvent?.EventType || 'EVENT'}</Text>
                  </View>
                  <Text style={styles.dateText}>{selectedEvent?.EventDate || 'TBA'}</Text>
                </View>
                <Text style={styles.detailsModalTitle} numberOfLines={2}>
                  {selectedEvent?.EventTitle}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setDetailsModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                style={styles.modalCloseBtn}
              >
                <Ionicons name="close" size={22} color={Colors.textPrimary} />
              </TouchableOpacity>
            </View>

            {/* Sheet Scrollable Body */}
            <ScrollView style={styles.detailsModalScroll} showsVerticalScrollIndicator={false}>
              {/* Photo Gallery Preview Section */}
              {(() => {
                if (!selectedEvent) return null;
                const images = getEventImages(selectedEvent);
                if (images.length === 0) return null;

                return (
                  <View style={styles.galleryPreviewSection}>
                    <View style={styles.gallerySectionHeader}>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                        <Ionicons name="images-outline" size={18} color={Colors.primary} />
                        <Text style={styles.gallerySectionTitle}>Event Photo Gallery</Text>
                      </View>
                      <Text style={styles.gallerySectionCount}>
                        {images.length} {images.length === 1 ? 'Photo' : 'Photos'}
                      </Text>
                    </View>

                    {/* Featured Image Tap to Open Fullscreen */}
                    <TouchableOpacity
                      activeOpacity={0.9}
                      style={styles.detailsHeroImageWrap}
                      onPress={() => handleOpenGallery(images, 0, selectedEvent.EventTitle || 'Event Photos')}
                    >
                      <Image
                        source={{ uri: images[0].url }}
                        style={styles.detailsHeroImage}
                        resizeMode="cover"
                      />
                      <View style={styles.detailsHeroOverlay}>
                        <Ionicons name="scan-outline" size={18} color="#FFFFFF" />
                        <Text style={styles.detailsHeroOverlayText}>Tap to View Full Screen</Text>
                      </View>
                    </TouchableOpacity>

                    {/* Horizontal Thumbnail Strip for Multiple Images */}
                    {images.length > 1 && (
                      <ScrollView
                        horizontal
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.thumbnailStrip}
                      >
                        {images.map((img, thumbIdx) => (
                          <TouchableOpacity
                            key={`thumb-${thumbIdx}`}
                            style={styles.thumbnailItem}
                            activeOpacity={0.8}
                            onPress={() => handleOpenGallery(images, thumbIdx, selectedEvent.EventTitle || 'Event Photos')}
                          >
                            <Image
                              source={{ uri: img.url }}
                              style={styles.thumbnailImage}
                              resizeMode="cover"
                            />
                            <View style={styles.thumbnailIndexTag}>
                              <Text style={styles.thumbnailIndexText}>{thumbIdx + 1}</Text>
                            </View>
                          </TouchableOpacity>
                        ))}
                      </ScrollView>
                    )}

                    {/* Open Gallery Button */}
                    <TouchableOpacity
                      style={styles.openGalleryFullBtn}
                      activeOpacity={0.85}
                      onPress={() => handleOpenGallery(images, 0, selectedEvent.EventTitle || 'Event Photos')}
                    >
                      <Ionicons name="albums-outline" size={18} color="#FFFFFF" />
                      <Text style={styles.openGalleryFullBtnText}>
                        Open Fullscreen Gallery ({images.length} Photos)
                      </Text>
                    </TouchableOpacity>
                  </View>
                );
              })()}

              {/* Event Description */}
              <View style={styles.detailsInfoCard}>
                <Text style={styles.detailsCardLabel}>About this Event</Text>
                <Text style={styles.detailsDescText}>
                  {selectedEvent?.Eventdesc || selectedEvent?.Description || 'No description provided for this event.'}
                </Text>

                {/* Coordinator Meta */}
                {!!selectedEvent?.EventManagerName && (
                  <View style={styles.detailsCoordinatorRow}>
                    <Ionicons name="person-circle" size={20} color={Colors.primary} />
                    <View style={{ flex: 1, marginLeft: Spacing.xs }}>
                      <Text style={styles.detailsCoordinatorLabel}>Event Coordinator</Text>
                      <Text style={styles.detailsCoordinatorValue}>
                        {selectedEvent.EventManagerName}
                        {selectedEvent.EventManagerNumber ? ` · ${selectedEvent.EventManagerNumber}` : ''}
                      </Text>
                    </View>
                  </View>
                )}
              </View>

              {/* Document Attachments (PDFs/Docs) if any */}
              {(() => {
                if (!selectedEvent) return null;
                const docs = getEventDocs(selectedEvent);
                if (docs.length === 0) return null;

                return (
                  <View style={styles.docsSection}>
                    <Text style={styles.detailsCardLabel}>Event Documents & Circulars</Text>
                    {docs.map((doc, dIdx) => (
                      <View key={`doc-${dIdx}`} style={styles.docItemCard}>
                        <View style={styles.docIconBox}>
                          <Ionicons
                            name={doc.type === 'pdf' ? 'document-text' : 'document-outline'}
                            size={20}
                            color="#DC2626"
                          />
                        </View>
                        <View style={{ flex: 1, marginLeft: 10 }}>
                          <Text style={styles.docFileName} numberOfLines={1}>
                            {doc.name}
                          </Text>
                          <Text style={styles.docFileType}>{doc.type.toUpperCase()} File</Text>
                        </View>
                        <TouchableOpacity
                          style={styles.docDownloadBtn}
                          onPress={() => handleOpenDoc(doc.url)}
                        >
                          <Ionicons name="download-outline" size={16} color="#0284C7" />
                          <Text style={styles.docDownloadBtnText}>Download</Text>
                        </TouchableOpacity>
                      </View>
                    ))}
                  </View>
                );
              })()}

              <View style={{ height: 40 }} />
            </ScrollView>
          </View>
        </View>
      </Modal>

      {/* ─── FULL-SCREEN IMAGE GALLERY VIEWER ─────────────────────────────────────── */}
      <Modal visible={galleryModalVisible} animationType="fade" transparent>
        <View style={styles.fullscreenGalleryContainer}>
          <StatusBar style="light" />

          {/* Top Floating Control Bar */}
          <SafeAreaView edges={['top']} style={styles.galleryTopBar}>
            <View style={styles.galleryHeaderContent}>
              {/* Back / Close Button */}
              <TouchableOpacity
                style={styles.galleryCircleBtn}
                onPress={() => setGalleryModalVisible(false)}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
              >
                <Ionicons name="chevron-back" size={24} color="#FFFFFF" />
              </TouchableOpacity>

              {/* Counter: e.g. 1 / 5 */}
              <View style={styles.galleryCounterBadge}>
                <Text style={styles.galleryCounterText}>
                  {galleryImages.length > 0 ? `${activeGalleryIndex + 1} / ${galleryImages.length}` : '0 / 0'}
                </Text>
              </View>

              {/* Right Action Icons: Share & Download */}
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {galleryImages[activeGalleryIndex]?.url && (
                  <TouchableOpacity
                    style={styles.galleryCircleBtn}
                    onPress={() => handleShareImage(galleryImages[activeGalleryIndex].url, galleryEventTitle)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons name="share-social-outline" size={20} color="#FFFFFF" />
                  </TouchableOpacity>
                )}

                <TouchableOpacity
                  style={styles.galleryCircleBtn}
                  onPress={() => handleSaveImageToGallery()}
                  disabled={savingImage}
                  hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                >
                  {savingImage ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Ionicons name="download-outline" size={20} color="#FFFFFF" />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          </SafeAreaView>

          {/* Main Swipable Image List */}
          <FlatList
            ref={galleryListRef}
            data={galleryImages}
            horizontal
            pagingEnabled
            showsHorizontalScrollIndicator={false}
            keyExtractor={(_, index) => `fullscreen-img-${index}`}
            getItemLayout={(_, index) => ({
              length: SCREEN_WIDTH,
              offset: SCREEN_WIDTH * index,
              index,
            })}
            onMomentumScrollEnd={(e) => {
              const newIndex = Math.round(e.nativeEvent.contentOffset.x / SCREEN_WIDTH);
              if (newIndex >= 0 && newIndex < galleryImages.length) {
                setActiveGalleryIndex(newIndex);
              }
            }}
            renderItem={({ item }) => (
              <View style={styles.fullscreenSlide}>
                <Image
                  source={{ uri: item.url }}
                  style={styles.fullscreenImage}
                  resizeMode="contain"
                />
              </View>
            )}
          />

          {/* Left / Right Arrow Navigation Buttons if Multiple Images */}
          {galleryImages.length > 1 && (
            <>
              {activeGalleryIndex > 0 && (
                <TouchableOpacity
                  style={[styles.navArrowBtn, styles.navArrowLeft]}
                  onPress={() => {
                    const prev = activeGalleryIndex - 1;
                    setActiveGalleryIndex(prev);
                    galleryListRef.current?.scrollToIndex({ index: prev, animated: true });
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="chevron-back" size={22} color="#FFFFFF" />
                </TouchableOpacity>
              )}

              {activeGalleryIndex < galleryImages.length - 1 && (
                <TouchableOpacity
                  style={[styles.navArrowBtn, styles.navArrowRight]}
                  onPress={() => {
                    const next = activeGalleryIndex + 1;
                    setActiveGalleryIndex(next);
                    galleryListRef.current?.scrollToIndex({ index: next, animated: true });
                  }}
                  activeOpacity={0.8}
                >
                  <Ionicons name="chevron-forward" size={22} color="#FFFFFF" />
                </TouchableOpacity>
              )}
            </>
          )}

          {/* Bottom Floating Info & Quick Action Bar */}
          <SafeAreaView edges={['bottom']} style={styles.galleryBottomBar}>
            <View style={styles.galleryBottomContent}>
              <View style={{ flex: 1, marginRight: 12 }}>
                <Text style={styles.galleryPhotoTitle} numberOfLines={1}>
                  {galleryImages[activeGalleryIndex]?.name || galleryEventTitle || 'Event Photo'}
                </Text>
                {galleryImages.length > 1 && (
                  <Text style={styles.gallerySwipeHint}>Swipe left / right to browse photos</Text>
                )}
              </View>

              {/* Prominent Save / Download Button */}
              <TouchableOpacity
                style={[styles.galleryDownloadPill, savingImage && { opacity: 0.75 }]}
                onPress={() => handleSaveImageToGallery()}
                disabled={savingImage}
                activeOpacity={0.85}
              >
                {savingImage ? (
                  <>
                    <ActivityIndicator size="small" color="#FFFFFF" />
                    <Text style={styles.galleryDownloadPillText}>Saving to Gallery...</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="cloud-download-outline" size={16} color="#FFFFFF" />
                    <Text style={styles.galleryDownloadPillText}>Save Image</Text>
                  </>
                )}
              </TouchableOpacity>
            </View>
          </SafeAreaView>

          {/* Toast Notification inside Fullscreen Gallery */}
          {!!toastMessage && (
            <View style={styles.toastContainer} pointerEvents="none">
              <View style={styles.toastPill}>
                <Ionicons name="checkmark-circle" size={18} color="#10B981" />
                <Text style={styles.toastText}>{toastMessage}</Text>
              </View>
            </View>
          )}
        </View>
      </Modal>

      {/* Toast Notification for Screen */}
      {!!toastMessage && !galleryModalVisible && (
        <View style={styles.toastContainer} pointerEvents="none">
          <View style={styles.toastPill}>
            <Ionicons name="checkmark-circle" size={18} color="#10B981" />
            <Text style={styles.toastText}>{toastMessage}</Text>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

// ─── STYLES ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  headerBox: {
    backgroundColor: Colors.surface,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
    zIndex: 10,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.background,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    height: 40,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  searchInput: {
    flex: 1,
    marginLeft: Spacing.sm,
    fontSize: 15,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.base,
    paddingBottom: Spacing.xxl,
  },
  emptyState: {
    padding: Spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: Spacing.xxl,
  },
  emptyIconBg: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.borderLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.lg,
  },
  emptyTitle: {
    ...Typography.titleMedium,
    color: Colors.textPrimary,
    marginBottom: Spacing.xs,
  },
  emptySub: {
    ...Typography.bodyMedium,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  loadingText: {
    marginTop: Spacing.md,
    fontSize: 14,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  eventCard: {
    backgroundColor: Colors.surface,
    padding: Spacing.base,
    marginBottom: Spacing.base,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E3E8F0',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  eventBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#D1FAE5',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: Radius.full,
    gap: 4,
  },
  eventBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#059669',
    textTransform: 'uppercase',
    fontFamily: Fonts.bold,
  },
  dateText: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '500',
    fontFamily: Fonts.medium,
  },
  eventTitle: {
    ...Typography.titleMedium,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  // Single preview image on list
  previewImageContainer: {
    width: '100%',
    height: 190,
    borderRadius: Radius.md,
    overflow: 'hidden',
    marginBottom: Spacing.sm,
    backgroundColor: '#17243A',
    position: 'relative',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  multiPhotoBadge: {
    position: 'absolute',
    bottom: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(0, 0, 0, 0.72)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  multiPhotoBadgeText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  expandHintBadge: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  eventDesc: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
    lineHeight: 20,
  },
  docIndicatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  docIndicatorText: {
    fontSize: 12,
    color: '#3156C5',
    fontWeight: '600',
    fontFamily: Fonts.semiBold,
  },
  cardFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: Spacing.sm,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    marginTop: Spacing.xs,
  },
  coordinatorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    marginRight: 8,
  },
  coordinatorText: {
    fontSize: 12,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  coordinatorName: {
    fontWeight: '600',
    color: Colors.textPrimary,
    fontFamily: Fonts.semiBold,
  },
  viewDetailsBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  viewDetailsText: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.primary,
    fontFamily: Fonts.bold,
  },

  // ─── DETAILS MODAL STYLES ──────────────────────────────────────────────────
  detailsModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    justifyContent: 'flex-end',
  },
  detailsModalSheet: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: Spacing.base,
    paddingHorizontal: Spacing.base,
    maxHeight: '92%',
  },
  detailsModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingBottom: Spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
    marginBottom: Spacing.md,
  },
  detailsTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 6,
  },
  detailsModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    lineHeight: 24,
    fontFamily: Fonts.extraBold,
  },
  modalCloseBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#F0F3F9',
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 10,
  },
  detailsModalScroll: {
    flexGrow: 1,
  },
  galleryPreviewSection: {
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: '#E3E8F0',
    marginBottom: Spacing.md,
  },
  gallerySectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  gallerySectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  gallerySectionCount: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.primary,
    fontFamily: Fonts.semiBold,
  },
  detailsHeroImageWrap: {
    width: '100%',
    height: 200,
    borderRadius: Radius.md,
    overflow: 'hidden',
    backgroundColor: '#17243A',
    position: 'relative',
    marginBottom: 10,
  },
  detailsHeroImage: {
    width: '100%',
    height: '100%',
  },
  detailsHeroOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
    paddingVertical: 7,
    borderRadius: Radius.sm,
  },
  detailsHeroOverlayText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  thumbnailStrip: {
    gap: 8,
    paddingBottom: 10,
  },
  thumbnailItem: {
    width: 68,
    height: 68,
    borderRadius: Radius.sm,
    overflow: 'hidden',
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    position: 'relative',
  },
  thumbnailImage: {
    width: '100%',
    height: '100%',
  },
  thumbnailIndexTag: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 4,
    paddingHorizontal: 4,
    paddingVertical: 1,
  },
  thumbnailIndexText: {
    color: '#FFF',
    fontSize: 9,
    fontWeight: '700',
    fontFamily: Fonts.bold,
  },
  openGalleryFullBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: Colors.primary,
    paddingVertical: 12,
    borderRadius: Radius.md,
    marginTop: 4,
  },
  openGalleryFullBtnText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  detailsInfoCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  detailsCardLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
    fontFamily: Fonts.bold,
  },
  detailsDescText: {
    fontSize: 14,
    lineHeight: 22,
    color: Colors.textPrimary,
    fontFamily: Fonts.regular,
  },
  detailsCoordinatorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: Spacing.md,
    paddingTop: Spacing.md,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  detailsCoordinatorLabel: {
    fontSize: 11,
    color: Colors.textMuted,
    fontFamily: Fonts.regular,
  },
  detailsCoordinatorValue: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  docsSection: {
    backgroundColor: '#FFFFFF',
    borderRadius: Radius.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  docItemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F6F8FC',
    borderRadius: Radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E3E8F0',
    marginTop: 8,
  },
  docIconBox: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#FEE2E2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  docFileName: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textPrimary,
    fontFamily: Fonts.bold,
  },
  docFileType: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  docDownloadBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0F4FF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    gap: 4,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  docDownloadBtnText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0284C7',
    fontFamily: Fonts.bold,
  },

  // ─── FULL-SCREEN GALLERY STYLES ────────────────────────────────────────────
  fullscreenGalleryContainer: {
    flex: 1,
    backgroundColor: '#000000',
    justifyContent: 'space-between',
  },
  galleryTopBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.65)',
  },
  galleryHeaderContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 10,
  },
  galleryCircleBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  galleryCounterBadge: {
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: Radius.full,
  },
  galleryCounterText: {
    fontSize: 14,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.5,
    fontFamily: Fonts.extraBold,
  },
  fullscreenSlide: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#000000',
  },
  fullscreenImage: {
    width: SCREEN_WIDTH,
    height: '80%',
  },
  navArrowBtn: {
    position: 'absolute',
    top: '50%',
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 20,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  navArrowLeft: {
    left: 12,
  },
  navArrowRight: {
    right: 12,
  },
  galleryBottomBar: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
  },
  galleryBottomContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.base,
    paddingVertical: 14,
  },
  galleryPhotoTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  gallerySwipeHint: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.65)',
    marginTop: 2,
    fontFamily: Fonts.regular,
  },
  galleryDownloadPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#0284C7',
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radius.full,
  },
  galleryDownloadPillText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    fontFamily: Fonts.bold,
  },
  // ─── TOAST NOTIFICATION STYLES ─────────────────────────────────────────────
  toastContainer: {
    position: 'absolute',
    top: 70,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 9999,
  },
  toastPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#17243A',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: Radius.full,
    gap: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 8,
    elevation: 10,
  },
  toastText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
    letterSpacing: 0.2,
    fontFamily: Fonts.bold,
  },
});

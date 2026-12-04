import React, { useRef, useState, useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { GooglePlacesAutocomplete } from 'react-native-google-places-autocomplete';
import { FONTS } from '../constants/fonts';
import {
  getGooglePlacesApiKey,
  getGooglePlacesRequestUrl,
  buildPlacesAutocompleteQuery,
} from '../utils/placesConfig';
import { placeSelectionToSearchQuery } from '../utils/placeDetails';

function createSessionToken() {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

const INPUT_HEIGHT = 49;

function PlainPlacesRows({
  placeholder,
  types,
  onPlaceSelected,
  onManualSubmit,
  onFocus,
  onBlur,
  containerStyle,
  inputStyle,
  initialValue,
  onChangeText,
  biasLatitude,
  biasLongitude,
  autoFocus,
  placeholderTextColor,
  renderLeftButton,
  renderRightButton,
  renderRow,
  renderHeaderComponent,
  listViewStyle,
  rowStyle,
  requestUrl,
  sessionToken,
  onSessionDone,
}) {
  const [text, setText] = useState(initialValue || '');
  const [rows, setRows] = useState([]);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const blurTimer = useRef(null);

  useEffect(() => {
    setText(initialValue || '');
  }, [initialValue]);

  useEffect(() => {
    const query = text.trim();
    if (!open || query.length < 2) {
      setRows([]);
      return undefined;
    }
    const handle = setTimeout(() => {
      const params = new URLSearchParams({
        input: query,
        ...buildPlacesAutocompleteQuery({
          sessiontoken: sessionToken,
          types,
          latitude: biasLatitude,
          longitude: biasLongitude,
        }),
      });
      fetch(`${requestUrl}/place/autocomplete/json?${params.toString()}`)
        .then((res) => res.json())
        .then((body) => {
          const predictions = Array.isArray(body?.predictions) ? body.predictions.slice(0, 5) : [];
          setRows(predictions);
          setError(body?.error_message ? String(body.error_message) : '');
        })
        .catch(() => setError('Could not load suggestions.'));
    }, 300);
    return () => clearTimeout(handle);
  }, [biasLatitude, biasLongitude, open, requestUrl, sessionToken, text, types]);

  const choose = (item) => {
    const selection = placeSelectionToSearchQuery(item, null);
    const display = selection.query || item?.description || '';
    setText(display);
    setRows([]);
    setOpen(false);
    onChangeText?.(display);
    onPlaceSelected?.({ data: item, details: null, selection });
    onSessionDone?.();
  };

  return (
    <View style={[styles.wrapper, containerStyle]}>
      <View style={styles.textInputContainer}>
        {renderLeftButton?.()}
        <TextInput
          style={[styles.textInput, styles.plainInput, inputStyle]}
          placeholder={placeholder}
          placeholderTextColor={placeholderTextColor}
          value={text}
          clearButtonMode="never"
          autoFocus={autoFocus}
          returnKeyType="search"
          onChangeText={(next) => {
            setText(next);
            setOpen(true);
            onChangeText?.(next);
          }}
          onFocus={() => {
            if (blurTimer.current) clearTimeout(blurTimer.current);
            setOpen(true);
            setError('');
            onFocus?.();
          }}
          onBlur={() => {
            blurTimer.current = setTimeout(() => setOpen(false), 250);
            onBlur?.();
          }}
          onSubmitEditing={() => {
            if (text.trim()) onManualSubmit?.(text.trim());
          }}
        />
        {renderRightButton?.()}
      </View>
      {open ? (
        <View style={[styles.plainList, listViewStyle]}>
          {renderHeaderComponent?.()}
          {rows.map((item) => (
            <Pressable
              key={item.place_id || item.description}
              accessibilityRole="button"
              onPress={() => choose(item)}
              style={[styles.row, rowStyle]}
            >
              {renderRow ? renderRow(item) : (
                <Text style={styles.description}>{item.description}</Text>
              )}
            </Pressable>
          ))}
        </View>
      ) : null}
      {error ? <Text style={styles.apiError}>{error}</Text> : null}
    </View>
  );
}

/**
 * Google Places Autocomplete with session tokens and 300ms debounce.
 */
export default function GooglePlacesAutocompleteField({
  placeholder = 'City, airport, address, or hotel',
  types,
  fetchDetails = true,
  onPlaceSelected,
  onManualSubmit,
  onFocus,
  onBlur,
  containerStyle,
  inputStyle,
  initialValue = '',
  onChangeText,
  biasLatitude,
  biasLongitude,
  autoFocus = false,
  placeholderTextColor = '#8E8E8E',
  renderLeftButton,
  renderRightButton,
  renderRow,
  renderHeaderComponent,
  listViewStyle,
  rowStyle,
  separatorStyle,
  enablePoweredByContainer = true,
  onReady,
  plainRows = false,
}) {
  const ref = useRef(null);
  const [sessionToken, setSessionToken] = useState(() => createSessionToken());
  const [apiError, setApiError] = useState('');
  const requestUrl = getGooglePlacesRequestUrl();
  const directApiKey = getGooglePlacesApiKey();
  const useServerProxy = Boolean(requestUrl);

  useEffect(() => {
    if (!initialValue || !ref.current?.setAddressText) return;
    ref.current.setAddressText(initialValue);
  }, [initialValue]);

  useEffect(() => {
    onReady?.({
      clear: () => {
        ref.current?.setAddressText?.('');
        onChangeText?.('');
      },
    });
  }, [onChangeText, onReady]);

  if (plainRows && useServerProxy) {
    return (
      <PlainPlacesRows
        placeholder={placeholder}
        types={types}
        onPlaceSelected={onPlaceSelected}
        onManualSubmit={onManualSubmit}
        onFocus={onFocus}
        onBlur={onBlur}
        containerStyle={containerStyle}
        inputStyle={inputStyle}
        initialValue={initialValue}
        onChangeText={onChangeText}
        biasLatitude={biasLatitude}
        biasLongitude={biasLongitude}
        autoFocus={autoFocus}
        placeholderTextColor={placeholderTextColor}
        renderLeftButton={renderLeftButton}
        renderRightButton={renderRightButton}
        renderRow={renderRow}
        renderHeaderComponent={renderHeaderComponent}
        listViewStyle={listViewStyle}
        rowStyle={rowStyle}
        requestUrl={requestUrl.url}
        sessionToken={sessionToken}
        onSessionDone={() => setSessionToken(createSessionToken())}
      />
    );
  }

  if (!useServerProxy && !directApiKey) {
    return (
      <View style={[styles.wrapper, containerStyle]}>
        <TextInput
          style={[styles.textInput, inputStyle]}
          placeholder={placeholder}
          placeholderTextColor="#8E8E8E"
          editable={false}
        />
        <Text style={styles.configError}>
          Location search is unavailable — Google Places API key is not configured.
        </Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrapper, containerStyle]}>
      <GooglePlacesAutocomplete
        ref={ref}
        placeholder={placeholder}
        minLength={2}
        debounce={300}
        fetchDetails={fetchDetails}
        enablePoweredByContainer={enablePoweredByContainer}
        keyboardShouldPersistTaps="always"
        renderLeftButton={renderLeftButton}
        renderRightButton={renderRightButton}
        renderRow={renderRow}
        renderHeaderComponent={renderHeaderComponent}
        listViewDisplayed="auto"
        keepResultsAfterBlur={false}
        disableScroll={false}
        requestUrl={requestUrl}
        onFail={(message) => {
          const text =
            typeof message === 'string' && message.trim()
              ? message
              : 'Could not load suggestions. Check that Places API is enabled on the server key.';
          setApiError(text);
        }}
        query={{
          key: useServerProxy ? 'via-server' : directApiKey,
          ...buildPlacesAutocompleteQuery({
            sessiontoken: sessionToken,
            types,
            latitude: biasLatitude,
            longitude: biasLongitude,
          }),
        }}
        GooglePlacesDetailsQuery={{
          sessiontoken: sessionToken,
        }}
        onPress={(data, details = null) => {
          setApiError('');
          const selection = placeSelectionToSearchQuery(data, details);
          const display = selection.query || data?.description || '';
          if (display && ref.current?.setAddressText) {
            ref.current.setAddressText(display);
          }
          onPlaceSelected?.({ data, details, selection });
          setSessionToken(createSessionToken());
        }}
        textInputProps={{
          placeholderTextColor,
          clearButtonMode: 'never',
          autoFocus,
          onChangeText: (text) => onChangeText?.(text),
          onFocus: () => {
            setApiError('');
            onFocus?.();
          },
          onBlur: () => onBlur?.(),
          onSubmitEditing: (e) => {
            const text = e?.nativeEvent?.text ?? '';
            if (text.trim()) onManualSubmit?.(text.trim());
          },
          returnKeyType: 'search',
        }}
        styles={{
          container: styles.container,
          textInputContainer: styles.textInputContainer,
          textInput: [styles.textInput, inputStyle],
          listView: [styles.listView, listViewStyle],
          row: [styles.row, rowStyle],
          separator: separatorStyle,
          description: styles.description,
          poweredContainer: styles.poweredContainer,
          powered: styles.powered,
        }}
      />
      {apiError ? <Text style={styles.apiError}>{apiError}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    zIndex: 1000,
    elevation: 1000,
    position: 'relative',
  },
  container: {
    flex: 0,
    position: 'relative',
    zIndex: 1000,
    elevation: 1000,
  },
  textInputContainer: {
    backgroundColor: 'transparent',
    borderTopWidth: 0,
    borderBottomWidth: 0,
    paddingHorizontal: 0,
    alignItems: 'center',
  },
  textInput: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: '#222',
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: 'rgb(224,224,224)',
    borderRadius: 5,
    height: INPUT_HEIGHT,
    paddingHorizontal: 12,
    margin: 0,
  },
  plainInput: { flex: 1, borderWidth: 0, backgroundColor: 'transparent' },
  plainList: { marginTop: 8, borderRadius: 12, overflow: 'hidden' },
  listView: {
    position: 'absolute',
    top: INPUT_HEIGHT + 4,
    left: 0,
    right: 0,
    maxHeight: 220,
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: 'rgb(224,224,224)',
    borderRadius: 8,
    zIndex: 2000,
    elevation: 24,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.12,
        shadowRadius: 8,
      },
      android: {},
    }),
  },
  row: {
    paddingVertical: 12,
    paddingHorizontal: 12,
    backgroundColor: '#fff',
  },
  description: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 14,
    color: '#222',
  },
  poweredContainer: {
    justifyContent: 'flex-end',
    backgroundColor: '#fff',
    borderBottomLeftRadius: 8,
    borderBottomRightRadius: 8,
  },
  powered: {
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: 'rgb(142,142,142)',
  },
  configError: {
    marginTop: 6,
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: 'rgb(233,128,128)',
  },
  apiError: {
    marginTop: 6,
    fontFamily: FONTS.NUNITO_SEMIBOLD,
    fontSize: 11,
    color: 'rgb(233,128,128)',
  },
});

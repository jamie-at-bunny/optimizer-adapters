import { Image, type ImageProps } from 'expo-image';
import { type ReactNode, useState } from 'react';
import { Image as NativeImage, ScrollView, StyleSheet, Text, View } from 'react-native';

import { bunny, domain, otherZone } from './bunny';

const photo = `https://${domain}/public.jpg`;

function Case({ id, title, code, children }: { id: string; title: string; code: string; children: ReactNode }) {
  return (
    <View style={styles.case} testID={id}>
      <Text style={styles.title}>{title}</Text>
      {children}
      <Text style={styles.code}>{code}</Text>
    </View>
  );
}

/** Shows the URL each image loaded, so you can see which width the device picked. */
function Loaded({ url }: { url: string }) {
  return (
    <Text selectable style={styles.loaded}>
      {url || 'Loading…'}
    </Text>
  );
}

function ExpoImageCase({ id, title, code, width, height, source, placeholder }: ExpoImageCaseProps) {
  const [url, setUrl] = useState('');

  return (
    <Case id={id} title={title} code={code}>
      <Image
        source={source}
        placeholder={placeholder}
        style={{ width, height }}
        onLoad={(event) => setUrl(event.source.url)}
      />
      <Loaded url={url} />
    </Case>
  );
}

interface ExpoImageCaseProps {
  id: string;
  title: string;
  code: string;
  width: number;
  height: number;
  source: ImageProps['source'];
  placeholder?: ImageProps['placeholder'];
}

function NativeImageCase() {
  const [url, setUrl] = useState('');

  return (
    <Case
      id="react-native-image"
      title="React Native <Image>"
      code="<Image source={bunny(photo, { aspectRatio: 16 / 9 })} />"
    >
      <NativeImage
        source={bunny(photo, { aspectRatio: 16 / 9 })}
        style={{ width: 300, height: 169 }}
        onLoad={(event) => setUrl(event.nativeEvent.source.uri)}
      />
      <Loaded url={url} />
    </Case>
  );
}

export default function App() {
  return (
    <ScrollView contentContainerStyle={styles.page}>
      <Text style={styles.heading}>Bunny Optimizer for React Native</Text>

      <ExpoImageCase
        id="small"
        title="expo-image, 120pt wide"
        code="<Image source={bunny(photo, { aspectRatio: 16 / 9 })} />"
        width={120}
        height={68}
        source={bunny(photo, { aspectRatio: 16 / 9 })}
      />

      <ExpoImageCase
        id="large"
        title="expo-image, 300pt wide"
        code="<Image source={bunny(photo, { aspectRatio: 16 / 9 })} />"
        width={300}
        height={169}
        source={bunny(photo, { aspectRatio: 16 / 9 })}
      />

      <ExpoImageCase
        id="crop"
        title="Square crop anchored to the top"
        code="bunny(photo, { width: 200, height: 200, position: 'top' })"
        width={200}
        height={200}
        source={bunny(photo, { width: 200, height: 200, position: 'top' })}
      />

      <ExpoImageCase
        id="placeholder"
        title="Low quality placeholder"
        code="placeholder={bunny(photo, { aspectRatio: 16 / 9, widths: [32], quality: 'low' })}"
        width={300}
        height={169}
        source={bunny(photo, { aspectRatio: 16 / 9, params: { sharpen: true } })}
        placeholder={bunny(photo, { aspectRatio: 16 / 9, widths: [32], quality: 'low' })}
      />

      <ExpoImageCase
        id="other-zone"
        title="Another Pull Zone in remoteZones"
        code="bunny(`https://${otherZone}/public.jpg`, { aspectRatio: 3 / 2 })"
        width={300}
        height={200}
        source={bunny(`https://${otherZone}/public.jpg`, { aspectRatio: 3 / 2 })}
      />

      <ExpoImageCase
        id="passthrough"
        title="Other hosts keep their URL"
        code="bunny('https://picsum.photos/id/1015/600/400', { aspectRatio: 3 / 2 })"
        width={300}
        height={200}
        source={bunny('https://picsum.photos/id/1015/600/400', { aspectRatio: 3 / 2 })}
      />

      <ExpoImageCase
        id="local"
        title="Bundled images stay local"
        code="bunny(require('./assets/landscape.jpg'), { aspectRatio: 16 / 9 })"
        width={300}
        height={157}
        source={bunny(require('./assets/landscape.jpg'), { aspectRatio: 16 / 9 })}
      />

      <NativeImageCase />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  page: { padding: 24, paddingTop: 72, backgroundColor: '#e1f2ff' },
  heading: { fontSize: 24, fontWeight: '700', color: '#183d6d', marginBottom: 24 },
  case: { marginBottom: 32 },
  title: { fontSize: 16, fontWeight: '600', color: '#183d6d', marginBottom: 8 },
  code: { fontFamily: 'Courier', fontSize: 12, color: '#183d6d', marginTop: 8 },
  loaded: { fontSize: 11, color: '#4a6a90', marginTop: 4 },
});

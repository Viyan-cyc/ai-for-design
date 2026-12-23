// Read only the dimensions needed to interpret coordinates. The browser displays
// the original image in the review overlay with its EXIF orientation applied.
function orientation(tiff) {
  if (tiff.length < 8) return 1;
  const order = tiff.toString('ascii', 0, 2);
  if (!['II', 'MM'].includes(order)) return 1;
  const u16 = (i) => (order === 'II' ? tiff.readUInt16LE(i) : tiff.readUInt16BE(i));
  const u32 = (i) => (order === 'II' ? tiff.readUInt32LE(i) : tiff.readUInt32BE(i));
  const start = u32(4);
  if (u16(2) !== 42 || start + 2 > tiff.length) return 1;
  const count = u16(start);
  for (let n = 0, i = start + 2; n < count && i + 12 <= tiff.length; n++, i += 12) {
    if (u16(i) === 274 && u16(i + 2) === 3 && u32(i + 4) === 1) return u16(i + 8);
  }
  return 1;
}

export function planImageInfo(data) {
  let width,
    height,
    extension,
    exif = 1;
  if (data.subarray(0, 8).equals(Buffer.from('89504e470d0a1a0a', 'hex'))) {
    extension = 'png';
    for (let i = 8; i + 12 <= data.length;) {
      const end = i + 8 + data.readUInt32BE(i);
      if (end + 4 > data.length) throw Error('PNG 数据不完整');
      const type = data.toString('ascii', i + 4, i + 8);
      if (type === 'IHDR' && end === i + 21) {
        width = data.readUInt32BE(i + 8);
        height = data.readUInt32BE(i + 12);
      }
      if (type === 'eXIf') exif = orientation(data.subarray(i + 8, end));
      if (type === 'IEND') break;
      i = end + 4;
    }
  } else if (data[0] === 255 && data[1] === 216) {
    extension = 'jpg';
    for (let i = 2; i < data.length && data[i] === 255;) {
      while (data[i] === 255) i++;
      const marker = data[i++];
      if (marker === 218 || marker === 217) break;
      if (i + 2 > data.length) throw Error('JPEG 数据不完整');
      const end = i + data.readUInt16BE(i);
      if (end < i + 2 || end > data.length) throw Error('JPEG 段长度无效');
      if (marker === 225 && data.toString('ascii', i + 2, i + 8) === 'Exif\0\0')
        exif = orientation(data.subarray(i + 8, end));
      if (marker >= 192 && marker <= 207 && ![196, 200, 204].includes(marker) && end >= i + 7) {
        height = data.readUInt16BE(i + 3);
        width = data.readUInt16BE(i + 5);
      }
      i = end;
    }
  }
  if (!width || !height || width * height > 16e6 || Math.max(width, height) > 10000)
    throw Error('需要有效 PNG/JPEG，最多 1600 万像素，长边不超过 10000 像素');
  return { extension, size: exif >= 5 && exif <= 8 ? [height, width] : [width, height] };
}

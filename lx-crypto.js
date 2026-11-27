// 洛雪自定义源脚本常用的 Buffer / crypto / zlib 兼容层。
// 目标是在 YesPlayMusic 的 QuickJS 环境里尽量复现 LX Music preload.js 的 globalThis.lx.utils。

const encoder = typeof TextEncoder !== 'undefined' ? new TextEncoder() : null
const decoder = typeof TextDecoder !== 'undefined' ? new TextDecoder() : null

function utf8Encode(text) {
  if (encoder) return encoder.encode(text)
  const bytes = []
  for (const char of unescape(encodeURIComponent(text))) bytes.push(char.charCodeAt(0))
  return new Uint8Array(bytes)
}

function utf8Decode(bytes) {
  if (decoder) return decoder.decode(bytes)
  let text = ''
  for (const byte of bytes) text += String.fromCharCode(byte)
  return decodeURIComponent(escape(text))
}

function base64Encode(bytes) {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk))
  }
  return btoa(binary)
}

function base64Decode(text) {
  const binary = atob(String(text).replace(/\s/g, ''))
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
  return bytes
}

function hexEncode(bytes) {
  let text = ''
  for (const byte of bytes) text += byte.toString(16).padStart(2, '0')
  return text
}

function hexDecode(text) {
  const normalized = String(text).replace(/[^0-9a-f]/gi, '')
  if (normalized.length % 2) throw new Error('无效的 hex 字符串')
  const bytes = new Uint8Array(normalized.length / 2)
  for (let i = 0; i < bytes.length; i++) {
    bytes[i] = parseInt(normalized.slice(i * 2, i * 2 + 2), 16)
  }
  return bytes
}

export class LXBuffer extends Uint8Array {
  constructor(value, encodingOrOffset, length) {
    if (typeof value === 'number' && typeof encodingOrOffset === 'string') {
      super(utf8Encode(String(value)).length)
      super.set(utf8Encode(String(value)))
    } else {
      super(value, encodingOrOffset, length)
    }
  }

  toString(encoding = 'utf8') {
    const format = String(encoding).toLowerCase().replace(/^utf-?/, 'utf')
    if (format === 'base64') return base64Encode(this)
    if (format === 'hex') return hexEncode(this)
    if (format === 'binary' || format === 'latin1' || format === 'latin-1') {
      let text = ''
      for (const byte of this) text += String.fromCharCode(byte)
      return text
    }
    return utf8Decode(this)
  }

  slice(start, end) {
    return new LXBuffer(super.slice(start, end))
  }

  subarray(start, end) {
    return new LXBuffer(super.subarray(start, end))
  }

  write(text, offset = 0, length, encoding = 'utf8') {
    const bytes = LXBuffer.from(text, encoding)
    const end = typeof length === 'number' ? offset + length : offset + bytes.length
    this.set(bytes.subarray(0, Math.max(0, end - offset)), offset)
    return Math.min(bytes.length, Math.max(0, this.length - offset))
  }

  equals(other) {
    const bytes = LXBuffer.from(other)
    if (bytes.length !== this.length) return false
    for (let i = 0; i < this.length; i++) if (bytes[i] !== this[i]) return false
    return true
  }
}

LXBuffer.from = function from(value, encoding = 'utf8', length) {
  if (value instanceof LXBuffer) return new LXBuffer(value)
  if (typeof value === 'string') {
    const format = String(encoding).toLowerCase()
    if (format === 'base64') return new LXBuffer(base64Decode(value))
    if (format === 'hex') return new LXBuffer(hexDecode(value))
    if (format === 'binary' || format === 'latin1' || format === 'latin-1') {
      const bytes = new Uint8Array(value.length)
      for (let i = 0; i < value.length; i++) bytes[i] = value.charCodeAt(i) & 0xff
      return new LXBuffer(bytes)
    }
    return new LXBuffer(utf8Encode(value))
  }
  if (typeof value === 'number') {
    return new LXBuffer(new Uint8Array(Math.max(0, value)))
  }
  if (value instanceof ArrayBuffer) {
    const offset = typeof encoding === 'number' ? encoding : 0
    const bytes = new Uint8Array(value, offset, length)
    return new LXBuffer(new Uint8Array(bytes))
  }
  if (ArrayBuffer.isView(value)) return new LXBuffer(new Uint8Array(value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength)))
  if (Array.isArray(value)) return new LXBuffer(Uint8Array.from(value))
  if (value && typeof value === 'object' && typeof value.length === 'number') {
    return new LXBuffer(Uint8Array.from(value))
  }
  throw new TypeError('Buffer.from: 不支持的输入类型')
}

LXBuffer.alloc = function alloc(size, fill = 0, encoding = 'utf8') {
  const bytes = new Uint8Array(Math.max(0, Number(size) || 0))
  if (fill) {
    const value = typeof fill === 'string' ? LXBuffer.from(fill, encoding) : LXBuffer.from([fill])
    for (let i = 0; i < bytes.length; i++) bytes[i] = value[i % value.length]
  }
  return new LXBuffer(bytes)
}

LXBuffer.allocUnsafe = LXBuffer.alloc

LXBuffer.concat = function concat(list, totalLength) {
  const arrays = Array.from(list || [])
  const length = typeof totalLength === 'number' ? totalLength : arrays.reduce((sum, item) => sum + item.length, 0)
  const result = new LXBuffer(length)
  let offset = 0
  for (const item of arrays) {
    const bytes = LXBuffer.from(item)
    result.set(bytes.subarray(0, length - offset), offset)
    offset += bytes.length
  }
  return result
}

LXBuffer.isBuffer = function isBuffer(value) {
  return value instanceof LXBuffer
}

function toBytes(value) {
  if (value instanceof LXBuffer || value instanceof Uint8Array) return value
  if (typeof value === 'string') return utf8Encode(value)
  if (typeof value === 'number') return LXBuffer.from([value])
  return LXBuffer.from(value)
}

// ---------- MD5 ----------
const MD5_S = new Uint8Array([
  7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22, 7, 12, 17, 22,
  5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20, 5, 9, 14, 20,
  4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23, 4, 11, 16, 23,
  6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21, 6, 10, 15, 21,
])
const MD5_K = new Uint32Array(64)
for (let i = 0; i < 64; i++) MD5_K[i] = Math.floor(Math.abs(Math.sin(i + 1)) * 4294967296) >>> 0

function md5Bytes(bytes) {
  const input = toBytes(bytes)
  const padded = new Uint8Array((input.length + 9 + 63) & ~63)
  padded.set(input)
  padded[input.length] = 0x80
  const bitLength = BigInt(input.length) * 8n
  const view = new DataView(padded.buffer)
  view.setUint32(padded.length - 8, Number(bitLength & 0xffffffffn), true)
  view.setUint32(padded.length - 4, Number((bitLength >> 32n) & 0xffffffffn), true)

  let a0 = 0x67452301
  let b0 = 0xefcdab89
  let c0 = 0x98badcfe
  let d0 = 0x10325476
  const words = new Uint32Array(16)

  for (let offset = 0; offset < padded.length; offset += 64) {
    for (let i = 0; i < 16; i++) words[i] = view.getUint32(offset + i * 4, true)
    let a = a0
    let b = b0
    let c = c0
    let d = d0
    for (let i = 0; i < 64; i++) {
      let f
      let g
      if (i < 16) {
        f = (b & c) | (~b & d)
        g = i
      } else if (i < 32) {
        f = (d & b) | (~d & c)
        g = (5 * i + 1) % 16
      } else if (i < 48) {
        f = b ^ c ^ d
        g = (3 * i + 5) % 16
      } else {
        f = c ^ (b | ~d)
        g = (7 * i) % 16
      }
      f = (f + a + MD5_K[i] + words[g]) >>> 0
      a = d
      d = c
      c = b
      b = (b + (((f << MD5_S[i]) | (f >>> (32 - MD5_S[i])))) >>> 0) >>> 0
    }
    a0 = (a0 + a) >>> 0
    b0 = (b0 + b) >>> 0
    c0 = (c0 + c) >>> 0
    d0 = (d0 + d) >>> 0
  }

  const output = new Uint8Array(16)
  const outView = new DataView(output.buffer)
  outView.setUint32(0, a0, true)
  outView.setUint32(4, b0, true)
  outView.setUint32(8, c0, true)
  outView.setUint32(12, d0, true)
  return output
}

// ---------- AES ----------
const AES_SBOX = LXBuffer.from(
  '637c777bf26b6fc53001672bfed7ab76ca82c97dfa5947f0add4a2af9ca472c0' +
  'b7fd9326363ff7cc34a5e5f171d8311504c723c31896059a071280e2eb27b275' +
  '09832c1a1b6e5aa0523bd6b329e32f8453d100ed20fcb15b6acbbe394a4c58cf' +
  'd0efaafb434d338545f9027f503c9fa851a3408f929d38f5bcb6da2110fff3d2' +
  'cd0c13ec5f974417c4a77e3d645d197360814fdc222a908846eeb814de5e0bdb' +
  'e0323a0a4906245cc2d3ac629195e479e7c8376d8dd54ea96c56f4ea657aae08' +
  'ba78252e1ca6b4c6e8dd741f4bbd8b8a703eb5664803f60e613557b986c11d9e' +
  'e1f8981169d98e949b1e87e9ce5528df8ca1890dbfe6426841992d0fb054bb16',
  'hex'
)
const AES_INV_SBOX = new Uint8Array(256)
for (let i = 0; i < 256; i++) AES_INV_SBOX[AES_SBOX[i]] = i

function expandAesKey(key) {
  const nk = key.length / 4
  const nr = nk + 6
  const words = new Uint32Array(4 * (nr + 1))
  for (let i = 0; i < nk; i++) {
    words[i] = ((key[i * 4] << 24) | (key[i * 4 + 1] << 16) | (key[i * 4 + 2] << 8) | key[i * 4 + 3]) >>> 0
  }
  let rcon = 1
  for (let i = nk; i < words.length; i++) {
    let temp = words[i - 1]
    if (i % nk === 0) {
      temp = ((temp << 8) | (temp >>> 24)) >>> 0
      temp = ((AES_SBOX[(temp >>> 24) & 0xff] << 24) | (AES_SBOX[(temp >>> 16) & 0xff] << 16) | (AES_SBOX[(temp >>> 8) & 0xff] << 8) | AES_SBOX[temp & 0xff]) >>> 0
      temp = (temp ^ (rcon << 24)) >>> 0
      rcon = ((rcon << 1) ^ (rcon & 0x80 ? 0x11b : 0)) & 0xff
    } else if (nk > 6 && i % nk === 4) {
      temp = ((AES_SBOX[(temp >>> 24) & 0xff] << 24) | (AES_SBOX[(temp >>> 16) & 0xff] << 16) | (AES_SBOX[(temp >>> 8) & 0xff] << 8) | AES_SBOX[temp & 0xff]) >>> 0
    }
    words[i] = (words[i - nk] ^ temp) >>> 0
  }
  return { words, nr }
}

function addRoundKey(state, words, round) {
  for (let c = 0; c < 4; c++) {
    const word = words[round * 4 + c]
    for (let r = 0; r < 4; r++) state[r + 4 * c] ^= (word >>> (24 - 8 * r)) & 0xff
  }
}

function aesEncryptBlock(block, words, nr) {
  const state = Uint8Array.from(block)
  addRoundKey(state, words, 0)
  for (let round = 1; round <= nr; round++) {
    for (let i = 0; i < 16; i++) state[i] = AES_SBOX[state[i]]
    const temp = Uint8Array.from(state)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) state[r + 4 * c] = temp[r + 4 * ((c + r) % 4)]
    }
    if (round !== nr) {
      for (let c = 0; c < 4; c++) {
        const i = 4 * c
        const a0 = state[i]
        const a1 = state[i + 1]
        const a2 = state[i + 2]
        const a3 = state[i + 3]
        const all = a0 ^ a1 ^ a2 ^ a3
        state[i] = a0 ^ all ^ gfMul2(a0 ^ a1)
        state[i + 1] = a1 ^ all ^ gfMul2(a1 ^ a2)
        state[i + 2] = a2 ^ all ^ gfMul2(a2 ^ a3)
        state[i + 3] = a3 ^ all ^ gfMul2(a3 ^ a0)
      }
    }
    addRoundKey(state, words, round)
  }
  return state
}

function gfMul2(value) {
  return ((value << 1) ^ (value & 0x80 ? 0x1b : 0)) & 0xff
}
function gfMul4(value) {
  return gfMul2(gfMul2(value))
}
function gfMul8(value) {
  return gfMul2(gfMul4(value))
}
function gfMul9(value) {
  return gfMul8(value) ^ value
}
function gfMul11(value) {
  return gfMul8(value) ^ gfMul2(value) ^ value
}
function gfMul13(value) {
  return gfMul8(value) ^ gfMul4(value) ^ value
}
function gfMul14(value) {
  return gfMul8(value) ^ gfMul4(value) ^ gfMul2(value)
}

function aesDecryptBlock(block, words, nr) {
  const state = Uint8Array.from(block)
  addRoundKey(state, words, nr)
  for (let round = nr - 1; round >= 0; round--) {
    const temp = Uint8Array.from(state)
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) state[r + 4 * c] = temp[r + 4 * ((c - r + 4) % 4)]
    }
    for (let i = 0; i < 16; i++) state[i] = AES_INV_SBOX[state[i]]
    addRoundKey(state, words, round)
    if (round !== 0) {
      for (let c = 0; c < 4; c++) {
        const i = 4 * c
        const s0 = state[i]
        const s1 = state[i + 1]
        const s2 = state[i + 2]
        const s3 = state[i + 3]
        state[i] = gfMul14(s0) ^ gfMul11(s1) ^ gfMul13(s2) ^ gfMul9(s3)
        state[i + 1] = gfMul9(s0) ^ gfMul14(s1) ^ gfMul11(s2) ^ gfMul13(s3)
        state[i + 2] = gfMul13(s0) ^ gfMul9(s1) ^ gfMul14(s2) ^ gfMul11(s3)
        state[i + 3] = gfMul11(s0) ^ gfMul13(s1) ^ gfMul9(s2) ^ gfMul14(s3)
      }
    }
  }
  return state
}

function parseAesMode(mode) {
  const text = String(mode || 'aes-128-cbc').toLowerCase()
  return /ecb/.test(text) ? 'ecb' : 'cbc'
}

function aesTransform(input, key, iv, mode, decrypt) {
  const keyBytes = toBytes(key)
  if (![16, 24, 32].includes(keyBytes.length)) throw new Error('AES 密钥长度必须为 16/24/32 字节')
  const { words, nr } = expandAesKey(keyBytes)
  const type = parseAesMode(mode)
  const ivBytes = type === 'cbc' ? LXBuffer.from(toBytes(iv || new Uint8Array(16))) : new Uint8Array(16)
  const bytes = toBytes(input)
  const blockSize = 16
  let padded
  if (decrypt) {
    if (!bytes.length || bytes.length % blockSize) throw new Error('密文长度不是 16 的倍数')
    padded = bytes
  } else {
    const padLength = blockSize - (bytes.length % blockSize)
    padded = new Uint8Array(bytes.length + padLength)
    padded.set(bytes)
    padded.fill(padLength, bytes.length)
  }
  const output = new Uint8Array(padded.length)
  let previous = Uint8Array.from(ivBytes.subarray(0, 16))
  for (let offset = 0; offset < padded.length; offset += blockSize) {
    const block = padded.subarray(offset, offset + blockSize)
    let result
    if (!decrypt && type === 'cbc') {
      const mixed = Uint8Array.from(block)
      for (let i = 0; i < blockSize; i++) mixed[i] ^= previous[i]
      result = aesEncryptBlock(mixed, words, nr)
      previous = result
    } else if (decrypt && type === 'cbc') {
      result = aesDecryptBlock(block, words, nr)
      for (let i = 0; i < blockSize; i++) result[i] ^= previous[i]
      previous = Uint8Array.from(block)
    } else {
      result = decrypt ? aesDecryptBlock(block, words, nr) : aesEncryptBlock(block, words, nr)
    }
    output.set(result, offset)
  }
  if (decrypt) {
    const padLength = output[output.length - 1]
    if (padLength > 0 && padLength <= blockSize && padLength <= output.length) {
      return new LXBuffer(output.subarray(0, output.length - padLength))
    }
  }
  return new LXBuffer(output)
}

// ---------- RSA NO_PADDING ----------
function derReadLength(bytes, offset) {
  const first = bytes[offset]
  if ((first & 0x80) === 0) return { length: first, next: offset + 1 }
  const count = first & 0x7f
  let length = 0
  for (let i = 0; i < count; i++) length = length * 256 + bytes[offset + 1 + i]
  return { length, next: offset + 1 + count }
}

function parseRsaPublicKey(key) {
  const text = String(key)
  const body = text
    .replace(/-----BEGIN [^-]+-----/g, '')
    .replace(/-----END [^-]+-----/g, '')
    .replace(/\s/g, '')
  let der
  try {
    der = base64Decode(body)
  } catch {
    // 有些源直接传 hex 形式的 modulus/exponent，用逗号分隔
    const parts = body.split(',')
    if (parts.length >= 2) {
      return { modulus: BigInt(`0x${parts[0]}`), exponent: BigInt(parts[1]) }
    }
    throw new Error('无法解析 RSA 公钥')
  }
  if (der[0] !== 0x30) throw new Error('无效的 RSA 公钥 DER')
  const seq = derReadLength(der, 1)
  let offset = seq.next
  const integers = []
  for (let i = 0; i < 2 && offset < der.length; i++) {
    if (der[offset] !== 0x02) throw new Error('无效的 RSA 公钥整数')
    const info = derReadLength(der, offset + 1)
    let value = 0n
    for (const byte of der.subarray(info.next, info.next + info.length)) value = (value << 8n) | BigInt(byte)
    integers.push(value)
    offset = info.next + info.length
  }
  if (integers.length !== 2) throw new Error('无效的 RSA 公钥')
  return { modulus: integers[0], exponent: integers[1] }
}

function rsaEncryptNoPadding(input, key) {
  if (typeof BigInt === 'undefined') throw new Error('当前环境不支持 BigInt，无法进行 RSA 加密')
  const { modulus, exponent } = parseRsaPublicKey(key)
  const size = Math.ceil(modulus.toString(16).length / 2)
  const bytes = toBytes(input)
  if (bytes.length > size) throw new Error('RSA 输入数据过长')
  const padded = new Uint8Array(size)
  padded.set(bytes, size - bytes.length)
  let value = 0n
  for (const byte of padded) value = (value << 8n) | BigInt(byte)
  let result = 1n
  let base = value % modulus
  let power = exponent
  while (power > 0n) {
    if (power & 1n) result = (result * base) % modulus
    base = (base * base) % modulus
    power >>= 1n
  }
  const hex = result.toString(16).padStart(size * 2, '0')
  return LXBuffer.from(hex, 'hex')
}

function randomBytes(size) {
  const bytes = new Uint8Array(Math.max(0, Number(size) || 0))
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes)
  } else {
    for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256)
  }
  return new LXBuffer(bytes)
}

export function createUtils(pako) {
  return {
    buffer: {
      from: LXBuffer.from,
      alloc: LXBuffer.alloc,
      allocUnsafe: LXBuffer.allocUnsafe,
      concat: LXBuffer.concat,
      isBuffer: LXBuffer.isBuffer,
      bufToString(buf, format) {
        return LXBuffer.from(buf).toString(format || 'utf8')
      },
    },
    crypto: {
      md5(input) {
        return hexEncode(md5Bytes(input))
      },
      aesEncrypt(buffer, mode, key, iv) {
        return aesTransform(buffer, key, iv, mode, false)
      },
      aesDecrypt(buffer, mode, key, iv) {
        return aesTransform(buffer, key, iv, mode, true)
      },
      aesEcbEncrypt(key, text) {
        return hexEncode(aesTransform(text, key, new Uint8Array(16), 'aes-128-ecb', false))
      },
      rsaEncrypt(buffer, key) {
        return rsaEncryptNoPadding(buffer, key)
      },
      randomBytes,
    },
    zlib: {
      inflate(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.inflate(toBytes(input))))
      },
      deflate(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.deflate(toBytes(input))))
      },
      inflateRaw(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.inflateRaw(toBytes(input))))
      },
      deflateRaw(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.deflateRaw(toBytes(input))))
      },
      gunzip(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.ungzip(toBytes(input))))
      },
      gzip(input) {
        return Promise.resolve().then(() => new LXBuffer(pako.gzip(toBytes(input))))
      },
    },
  }
}

export { hexEncode, LXBuffer as Buffer }

import { Contract, JsonRpcProvider, getAddress } from 'https://esm.sh/ethers@6.13.0';

const ZERO_ADDR = '0x0000000000000000000000000000000000000000';

const PAIR_V2_ABI = [
  'function token0() external view returns (address)',
  'function token1() external view returns (address)',
  'function getReserves() external view returns (uint112 reserve0, uint112 reserve1, uint32 blockTimestampLast)',
];

const ERC20_META_ABI = [
  'function decimals() external view returns (uint8)',
  'function symbol() external view returns (string)',
];

const CHAIN_CONFIG = {
  bsc: {
    chainId: 56,
    rpcs: [
      'https://bsc-dataseed.binance.org/',
      'https://bsc-rpc.publicnode.com',
    ],
    gtNetwork: 'bsc',
    dexes: ['pancakeswap_v2', 'biswap'],
    baseTokens: {
      WBNB: '0xbb4CdB9CBd36B01bD1cBaEBF2De08d9173bc095c',
      USDT: '0x55d398326f99059fF775485246999027B3197955',
      USDC: '0x8AC76a51cc950d9822D68b83fE1Ad97B32Cd580d',
    },
    seedTokens: [
      { symbol: 'CAKE', address: '0x0E09FaBB73Bd3Ade0a17ECC321fD13a19e81cE82' },
      { symbol: 'TWT', address: '0x4B0F1812e5Df2A09796481Ff14017e6005508003' },
      { symbol: 'SFP', address: '0xD41FDb03Ba84762dD66a0af1a6C8540FF1ba5dfb' },
      { symbol: 'XVS', address: '0xcF6BB5389c92Bdda8a3747Ddb454cB7a64626C63' },
      { symbol: 'LINK', address: '0xF8A0BF9cF54Bb92F17374d9e9A321E6a111a51bD' },
      { symbol: 'UNI', address: '0xBf5140A22578168FD562DCcF235E5D43A02ce9B1' },
      { symbol: 'ADA', address: '0x3EE2200Efb3400fAbB9AacF31297cBdD1d435D47' },
      { symbol: 'DOGE', address: '0xbA2aE424d960c26247Dd6c32edC70B295c744C43' },
      { symbol: 'XRP', address: '0x1D2F0da169ceB9fC7B3144628dB156f3F6c60dBE' },
      { symbol: 'LTC', address: '0x4338665CBB7B2485A8855A139b75D5e34AB0DB94' },
      { symbol: 'RRTRN', address: '0xE7c921e2f78a9BCA5e959acf4517501F426BfE30' },
    ],
  },
  polygon: {
    chainId: 137,
    rpcs: [
      'https://polygon-bor-rpc.publicnode.com',
      'https://polygon-rpc.com',
    ],
    gtNetwork: 'polygon_pos',
    dexes: ['quickswap', 'sushiswap'],
    baseTokens: {
      WPOL: '0x0d500b1d8e8ef31e21c99d1db9a6444d3adf1270',
      USDC: '0x3c499c542cef5e3811e1192ce70d8cc03d5c3359',
      USDT: '0xc2132D05D31c914a87C6611C10748AEb04B58e8F',
    },
    seedTokens: [
      { symbol: 'JPYC', address: '0xE7C3D8C9a439feDe00D2600032D5dB0Be71C3c29' },
      { symbol: 'XSGD', address: '0x769434dca8b37780d87a42cb9839d34c5f0212b7' },
      { symbol: 'tGBP', address: '0x27f6c8289550fce67f6b50bed1f519966afe5287' },
      { symbol: 'AUSD', address: '0x00000000efe302beaa2b3e6e1b18d08d69a9012a' },
    ],
  },
};

function safeChecksum(addr) {
  if (typeof addr !== 'string') return null;
  const trimmed = addr.trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(trimmed)) return null;
  try {
    return getAddress(trimmed.toLowerCase());
  } catch (_) {
    return null;
  }
}

async function getWorkingProvider(chainKey) {
  const cfg = CHAIN_CONFIG[chainKey] || CHAIN_CONFIG.bsc;
  for (const url of cfg.rpcs) {
    try {
      const provider = new JsonRpcProvider(url, cfg.chainId);
      await provider.getBlockNumber();
      return provider;
    } catch (_) {
      continue;
    }
  }
  throw new Error(`No working RPC provider for ${chainKey}`);
}

async function fetchJsonSafe(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status} from ${url}`);
  return res.json();
}

function parsePoolRecord(pool, gtNetwork, dexLabel) {
  const attrs = pool?.attributes || {};
  const rels = pool?.relationships || {};
  const rawPoolId = rels?.pool?.data?.id || pool?.id || '';
  const poolAddr = safeChecksum(rawPoolId.replace(`${gtNetwork}_`, ''));
  if (!poolAddr || poolAddr === ZERO_ADDR) return null;

  const baseId = rels?.base_token?.data?.id || '';
  const quoteId = rels?.quote_token?.data?.id || '';
  const tokenAddr = safeChecksum(baseId.replace(`${gtNetwork}_`, ''));
  const quoteAddr = safeChecksum(quoteId.replace(`${gtNetwork}_`, ''));
  if (!tokenAddr || !quoteAddr || tokenAddr === quoteAddr) return null;

  const nameParts = String(attrs.name || '').split('/').map((s) => s.trim());
  const tokenSymbol = (nameParts[0] || 'TOKEN').toUpperCase();
  const quoteSymbol = (nameParts[1] || 'BASE').toUpperCase();

  const liquidityUsd = Number(attrs.reserve_in_usd || 0);
  const volume24h = Number(attrs?.volume_usd?.h24 || 0);
  const priceUsd = Number(attrs.base_token_price_usd || 0);
  const change24hPct = Number(attrs?.price_change_percentage?.h24 || 0);

  return {
    id: `${tokenAddr.toLowerCase()}-${poolAddr.toLowerCase()}`,
    name: `${tokenSymbol}/${quoteSymbol}`,
    symbol: tokenSymbol,
    tokenAddress: tokenAddr,
    quoteSymbol,
    quoteAddress: quoteAddr,
    poolAddress: poolAddr,
    dex: dexLabel,
    priceUsd,
    change24hPct,
    liquidityUsd,
    volume24h,
    verifiedV2: false,
    decimals: 18,
  };
}

/**
 * Validates that a pool is a 20-byte V2-style pair with non-zero reserves
 * containing both tokenA and tokenB, and resolves tokenA decimals.
 */
export async function validateV2PoolOnChain(provider, poolAddress, tokenA, tokenB) {
  const poolChk = safeChecksum(poolAddress);
  const addrA = safeChecksum(tokenA);
  const addrB = safeChecksum(tokenB);
  if (!poolChk || poolChk === ZERO_ADDR || !addrA || !addrB) {
    return { valid: false, reason: 'Invalid pool or token address' };
  }

  try {
    const pair = new Contract(poolChk, PAIR_V2_ABI, provider);
    const [t0, t1, reserves] = await Promise.all([
      pair.token0(),
      pair.token1(),
      pair.getReserves(),
    ]);

    const c0 = safeChecksum(t0);
    const c1 = safeChecksum(t1);
    const r0 = BigInt(reserves[0] ?? reserves.reserve0 ?? 0);
    const r1 = BigInt(reserves[1] ?? reserves.reserve1 ?? 0);

    if (!c0 || !c1 || r0 <= 0n || r1 <= 0n) {
      return { valid: false, reason: 'Zero reserves or non-V2 pair' };
    }

    const pairSet = new Set([c0.toLowerCase(), c1.toLowerCase()]);
    if (!pairSet.has(addrA.toLowerCase()) || !pairSet.has(addrB.toLowerCase())) {
      return { valid: false, reason: 'Pool tokens do not match selected pair' };
    }

    let decimals = 18;
    try {
      const erc20 = new Contract(addrA, ERC20_META_ABI, provider);
      decimals = Number(await erc20.decimals());
    } catch (_) {}

    return {
      valid: true,
      poolAddress: poolChk,
      token0: c0,
      token1: c1,
      reserve0: r0,
      reserve1: r1,
      decimals,
    };
  } catch (err) {
    return { valid: false, reason: err?.shortMessage || err?.message || 'V2 check failed' };
  }
}

/**
 * Fetches 24h trending & DEX V2 pool candidates in memory without writing to disk.
 * Releases prior data by returning a fresh array per call.
 */
export async function discover24hV2PoolsInMemory(chainKey = 'bsc', options = {}) {
  const key = chainKey === 'polygon' ? 'polygon' : 'bsc';
  const cfg = CHAIN_CONFIG[key];
  const minLiquidityUsd = Number(options.minLiquidityUsd ?? 1000);
  const minVolume24hUsd = Number(options.minVolume24hUsd ?? 0);
  const verifyLimit = Number(options.verifyLimit ?? 25);

  const candidates = new Map();

  // 1. 24h trending pools on GeckoTerminal for the chain
  try {
    const trendingUrl = `https://api.geckoterminal.com/api/v2/networks/${cfg.gtNetwork}/trending_pools?duration=24h`;
    const trendingJson = await fetchJsonSafe(trendingUrl);
    for (const pool of trendingJson?.data || []) {
      const dexId = String(pool?.relationships?.dex?.data?.id || 'dex');
      const parsed = parsePoolRecord(pool, cfg.gtNetwork, dexId);
      if (parsed && parsed.liquidityUsd >= minLiquidityUsd && parsed.volume24h >= minVolume24hUsd) {
        candidates.set(parsed.id, parsed);
      }
    }
  } catch (_) {}

  // 2. Top pools across V2 DEXes on the chain
  for (const dexId of cfg.dexes) {
    try {
      const dexUrl = `https://api.geckoterminal.com/api/v2/networks/${cfg.gtNetwork}/dexes/${dexId}/pools?page=1`;
      const dexJson = await fetchJsonSafe(dexUrl);
      for (const pool of dexJson?.data || []) {
        const parsed = parsePoolRecord(pool, cfg.gtNetwork, dexId);
        if (parsed && parsed.liquidityUsd >= minLiquidityUsd && parsed.volume24h >= minVolume24hUsd) {
          if (!candidates.has(parsed.id)) {
            candidates.set(parsed.id, parsed);
          }
        }
      }
    } catch (_) {}
  }

  // Sort by absolute 24h % movement first so active movers appear near the top
  const sorted = Array.from(candidates.values()).sort(
    (a, b) => Math.abs(b.change24hPct) - Math.abs(a.change24hPct) || b.volume24h - a.volume24h
  );

  // Verify top N candidate pools on-chain with ethers.js V2 calls
  const provider = await getWorkingProvider(key);
  const verified = [];

  for (const item of sorted.slice(0, verifyLimit)) {
    const check = await validateV2PoolOnChain(provider, item.poolAddress, item.tokenAddress, item.quoteAddress);
    if (check.valid) {
      verified.push({
        ...item,
        verifiedV2: true,
        decimals: check.decimals,
      });
    }
  }

  return verified;
}

export function getChainBases(chainKey = 'bsc') {
  return (CHAIN_CONFIG[chainKey] || CHAIN_CONFIG.bsc).baseTokens;
}

export function getChainSeedTokens(chainKey = 'bsc') {
  return (CHAIN_CONFIG[chainKey] || CHAIN_CONFIG.bsc).seedTokens;
}

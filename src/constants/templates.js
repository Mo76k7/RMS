export const CURATED_TEMPLATES = [
  // 1. Image 1: Milk to Charcoal (Warm Minimalist / Scandi Cafe)
  {
    id: 'nordic_oat',
    name: 'Nordic Oat',
    tagline: 'Warm minimal, milk & charcoal tones',
    icon: '🥛',
    colors: {
      primary: '#232323',       // Charcoal
      primary_hover: '#121212',
      surface: '#FBF7F4',       // Milk
      card: '#FFFFFF',
      accent: '#E5DED2',        // Oat
      accent_text: '#685D54',   // Mocha
      border: '#E5DED2',        // Oat
      text: '#232323',          // Charcoal
      muted_text: '#A39382'     // Taupe
    }
  },

  // 2. Image 2: Deep Blue to Cyan (Oceanic / Modern Tech Bar)
  {
    id: 'ocean_cyan',
    name: 'Ocean Cobalt',
    tagline: 'Deep navy, vivid cerulean & clean ice blue',
    icon: '🌊',
    colors: {
      primary: '#0077B6',       // Vivid Cerulean
      primary_hover: '#03045E',  // Deep Navy
      surface: '#F4FAFD',       // Ultra-soft tint based on #CAF0F8
      card: '#FFFFFF',
      accent: '#CAF0F8',        // Pale Ice
      accent_text: '#03045E',   // Navy
      border: '#90E0EF',        // Soft Aqua
      text: '#03045E',          // Deep Navy
      muted_text: '#0077B6'     // Blue
    }
  },

  // 3. Image 3: Keppel / Celadon / Vanilla / Giant Orange (Bistro Sunset)
  {
    id: 'sunset_bistro',
    name: 'Sunset Bistro',
    tagline: 'Keppel green, warm vanilla & vibrant terracotta',
    icon: '🍹',
    colors: {
      primary: '#2BBAA5',       // Keppel Green
      primary_hover: '#229987',
      surface: '#FFFEFA',       // Warm milk tint
      card: '#FFFFFF',
      accent: '#FAECB6',        // Vanilla
      accent_text: '#F96635',   // Giants Orange
      border: '#93D3AE',        // Celadon
      text: '#1F2937',
      muted_text: '#4B5563'
    }
  },

  // 4. Image 4: Forest Teal & Neon Tangerine (Botanical Tangerine)
  {
    id: 'botanical_tangerine',
    name: 'Botanical Citrus',
    tagline: 'Deep eucalyptus teal with bold tangerine highlights',
    icon: '🍊',
    colors: {
      primary: '#053A41',       // Deep Eucalyptus Teal
      primary_hover: '#020C0F',  // Pitch Teal
      surface: '#F3F9F9',       // Cool mint tint
      card: '#FFFFFF',
      accent: '#FC931F',        // Bold Tangerine
      accent_text: '#FFFFFF',
      border: '#1C7C84',        // Mid Teal
      text: '#020C0F',          // Deep Midnight
      muted_text: '#044F58'     // Forest Teal
    }
  },

  // 5. Image 5: Sunset Dusk (Midnight to Crimson & Coral)
  {
    id: 'crimson_dusk',
    name: 'Crimson Dusk',
    tagline: 'Midnight slate, coral peach & rich crimson',
    icon: '🌇',
    colors: {
      primary: '#B51A2B',       // Vivid Crimson Red
      primary_hover: '#541A2E',  // Deep Wine
      surface: '#FAF7F7',       // Crisp porcelain tint
      card: '#FFFFFF',
      accent: '#FFA586',        // Warm Coral Peach
      accent_text: '#541A2E',   // Deep Wine
      border: '#384358',        // Slate Blue
      text: '#161E2F',          // Midnight Charcoal
      muted_text: '#242F49'     // Slate Navy
    }
  },

  // 6. Image 6: Emerald Monochrome (Lush Botanical)
  {
    id: 'emerald_luxe',
    name: 'Emerald Luxe',
    tagline: 'Deep pine, rich seafoam & pale sage accents',
    icon: '🌿',
    colors: {
      primary: '#0B2B26',       // Deep Forest Pine
      primary_hover: '#051F20',  // Midnight Pine
      surface: '#F6FAF8',       // Ultra pale mint based on #DAF1DE
      card: '#FFFFFF',
      accent: '#DAF1DE',        // Pale Sage White
      accent_text: '#0B2B26',   // Forest Pine
      border: '#8EB69B',        // Sage
      text: '#051F20',          // Deepest Emerald
      muted_text: '#235347'     // Medium Pine
    }
  },

  // 7. Image 7: Roasted Coffee & Warm Cashmere
  {
    id: 'espresso_cashmere',
    name: 'Espresso Cashmere',
    tagline: 'Burgundy roast, rich mocha & creamy cashmere',
    icon: '☕',
    colors: {
      primary: '#561C24',       // Deep Burgundy Roast
      primary_hover: '#401319',
      surface: '#FAF8F5',       // Warm linen tint
      card: '#FFFFFF',
      accent: '#E8D8C4',        // Cream Cashmere
      accent_text: '#561C24',   // Burgundy Roast
      border: '#C7B7A3',        // Warm Sand Taupe
      text: '#561C24',          // Deep Burgundy
      muted_text: '#6D2932'     // Wine Roast
    }
  },

  // 8. Warmish (Terracotta Orange & Creamy Peach)
  {
    id: 'warmish',
    name: 'Warmish',
    description: 'Warm terracotta orange, creamy peach surfaces, and soft earthy borders.',
    tagline: 'Warm terracotta orange, creamy peach surfaces, and soft earthy borders.',
    icon: '🥐',
    colors: {
      primary: '#E86315',
      primary_hover: '#CF520D',
      surface: '#FFFBF8',
      card: '#FFFFFF',
      accent: '#FFF5EC',
      accent_soft: '#F8ECE1',
      accent_text: '#E86315',
      text: '#1E1E1E',
      muted_text: '#5C554F',
      border: '#EFE6DD',
      border_subtle: '#EADCCF',
    },
  },

  // 9. Bole Forest Green
  {
    id: 'forest_green',
    name: 'Bole Forest Green',
    description: 'Clean white surfaces with premium dark forest green accents.',
    tagline: 'Clean white surfaces with premium dark forest green accents.',
    icon: '🌲',
    colors: {
      primary: '#144734',
      primary_hover: '#0f3627',
      surface: '#F9FAFB',
      card: '#FFFFFF',
      accent: '#ECFDF5', // emerald-50
      accent_soft: '#F3F4F6', // gray-100
      accent_text: '#047857', // emerald-700
      text: '#111827',
      muted_text: '#6B7280',
      border: '#F3F4F6',
      border_subtle: '#E5E7EB',
    },
  }
];


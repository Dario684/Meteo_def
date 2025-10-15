const express = require('express');
const axios = require('axios');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 8000;

// Middleware
app.use(cors());
app.use(express.json());

// Funzione per ottenere lat/long da nome città (usa Nominatim)
const getCoordinates = async (city) => {
  try {
    const response = await axios.get(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(city)}&format=json&limit=1`,
      {
        headers: {
          'User-Agent': 'WeatherApp/1.0 (your-email@example.com)' // Sostituisci con il tuo email
        }
      }
    );
    const data = response.data[0];
    if (data) {
      return { lat: parseFloat(data.lat), lon: parseFloat(data.lon), country: data.address?.country_code?.toUpperCase() || 'IT' };
    }
    return null;
  } catch (error) {
    console.error('Errore geolocalizzazione:', error.message);
    return null;
  }
};

// Funzione per mappare i codici meteo di Open-Meteo alle icone del frontend
const getIconCode = (weatherCode) => {
  switch (weatherCode) {
    case 0: case 1: return '01d'; // Sereno
    case 2: case 3: return '02d'; // Parzialmente nuvoloso
    case 45: case 48: return '50d'; // Nebbia
    case 51: case 53: case 55: return '09d'; // Pioggia leggera
    case 61: case 63: case 65: return '10d'; // Pioggia
    case 71: case 73: case 75: case 77: return '13d'; // Neve
    case 95: case 96: case 99: return '11d'; // Temporale
    default: return '03d'; // Nuvole
  }
};

// Funzione per ottenere una descrizione testuale dal codice meteo
const getWeatherDescription = (weatherCode) => {
  switch (weatherCode) {
    case 0: case 1: return 'Cielo sereno';
    case 2: case 3: return 'Nuvole sparse';
    case 45: case 48: return 'Nebbia';
    case 51: case 53: case 55: return 'Pioggia leggera';
    case 61: case 63: case 65: return 'Pioggia';
    case 71: case 73: case 75: case 77: return 'Neve';
    case 95: case 96: case 99: return 'Temporale';
    default: return 'Condizioni meteo correnti';
  }
};

// Endpoint per ottenere i dati meteo di una singola città
app.get('/api/v1/weather/:city', async (req, res) => {
  const city = req.params.city;

  if (!city) {
    return res.status(400).json({ success: false, error: 'Inserisci una città.' });
  }

  try {
    const coords = await getCoordinates(city);
    if (!coords) {
      return res.status(404).json({ success: false, error: 'Città non trovata.' });
    }

    const response = await axios.get(
      `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,weather_code,wind_speed_10m&timezone=Europe/Rome&forecast_days=1`
    );
    
    const weatherData = response.data.current;

    const formattedData = {
      city: city.charAt(0).toUpperCase() + city.slice(1),
      country: coords.country,
      temperature: Math.round(weatherData.temperature_2m),
      description: getWeatherDescription(weatherData.weather_code),
      icon: getIconCode(weatherData.weather_code),
      humidity: weatherData.relative_humidity_2m,
      wind_speed: Math.round(weatherData.wind_speed_10m * 3.6),
      feels_like: Math.round(weatherData.apparent_temperature),
    };

    res.json({ success: true, data: formattedData });
  } catch (error) {
    console.error('Errore durante il fetch dei dati meteo:', error.message);
    res.status(500).json({ success: false, error: 'Errore del server. Riprova più tardi.' });
  }
});

// Endpoint per ottenere i dati meteo di più città
app.post('/api/v1/weather/multiple', async (req, res) => {
  const cities = req.body.cities || ['Roma', 'Milano'];

  try {
    const promises = cities.map(async (city) => {
      const coords = await getCoordinates(city);
      if (!coords) return null;

      const response = await axios.get(
        `https://api.open-meteo.com/v1/forecast?latitude=${coords.lat}&longitude=${coords.lon}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=Europe/Rome&forecast_days=1`
      );
      
      const weatherData = response.data.current;

      return {
        city: city.charAt(0).toUpperCase() + city.slice(1),
        country: coords.country,
        temperature: Math.round(weatherData.temperature_2m),
        description: getWeatherDescription(weatherData.weather_code),
        icon: getIconCode(weatherData.weather_code),
        humidity: weatherData.relative_humidity_2m,
        wind_speed: Math.round(weatherData.wind_speed_10m * 3.6),
        feels_like: Math.round(weatherData.apparent_temperature),
      };
    });

    const results = (await Promise.all(promises)).filter(Boolean);

    if (results.length === 0) {
      return res.status(404).json({ success: false, error: 'Nessuna città trovata.' });
    }

    res.json({ success: true, data: results });
  } catch (error) {
    console.error('Errore durante il fetch dei dati multi-città:', error.message);
    res.status(500).json({ success: false, error: 'Errore del server. Riprova più tardi.' });
  }
});

// Avvio del server
app.listen(PORT, () => {
  console.log(`Server in esecuzione su http://localhost:${PORT}`);
  console.log('Backend meteo con Open-Meteo attivo!');
});
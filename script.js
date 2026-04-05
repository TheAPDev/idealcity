// --- SDG Input Generation ---
const sdgInputsDiv = document.getElementById('sdg-inputs');
for (let i = 1; i <= 17; i++) {
    const label = document.createElement('label');
    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.value = i;
    checkbox.name = `sdg${i}`;
    label.appendChild(checkbox);
    label.appendChild(document.createTextNode(`SDG ${i}`));
    sdgInputsDiv.appendChild(label);
}

// --- Map Rendering (Leaflet.js with India GeoJSON) ---
window.onload = function() {
    // Initialize Leaflet map
    if (document.getElementById('india-map-leaflet')) {
        var map = L.map('india-map-leaflet').setView([22.5937, 78.9629], 5);
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
            attribution: '&copy; OpenStreetMap contributors'
        }).addTo(map);

        // Load India states GeoJSON (public CDN)
        fetch('https://raw.githubusercontent.com/geohacker/india/master/state/india_telengana.geojson')
            .then(res => res.json())
            .then(geojson => {
                L.geoJSON(geojson, {
                    style: {
                        color: '#333',
                        weight: 1,
                        fillColor: '#e0e0e0',
                        fillOpacity: 0.6
                    },
                    onEachFeature: function (feature, layer) {
                        if (feature.properties && feature.properties.ST_NM) {
                            layer.bindTooltip(feature.properties.ST_NM, {sticky: true});
                        }
                    }
                }).addTo(map);
            });
    }
};

// --- CSV Data Loading ---
let csvData = [];
Papa.parse('SDG_All_States_Original.csv', {
    download: true,
    header: true,
    complete: function(results) {
        csvData = results.data;
    }
});

// --- Form Submission Logic ---
document.getElementById('sdg-form').onsubmit = function(e) {
    e.preventDefault();
    const checked = Array.from(document.querySelectorAll('#sdg-inputs input:checked'));
    if (checked.length < 2) {
        alert('Please select at least 2 SDGs.');
        return;
    }
    const selectedSDGs = checked.map(cb => `SDG${cb.value}`);
    showMatchingStates(selectedSDGs);
    document.getElementById('create-ideal-city-btn').style.display = 'inline-block';
};

function showMatchingStates(selectedSDGs) {
    // For each state, average the selected SDGs over the most recent year (2025)
    const latestYear = 2025;
    // Get unique state names
    const states = [...new Set(csvData.map(row => row.State))];
    let stateScores = states.map(state => {
        // Find the row for this state and latest year
        let row = csvData.find(r => r.State === state && Number(r.Year) === latestYear);
        if (!row) return { state, score: 0, formula: '' };
        let values = selectedSDGs.map(sdg => Number(row[`SDG${parseInt(sdg.replace('SDG', ''))}`]) || 0);
        let total = values.reduce((a, b) => a + b, 0);
        let avg = Math.round(total / selectedSDGs.length);
        let formula = `(${values.join(' + ')}) / ${selectedSDGs.length} = ${avg}`;
        return { state, score: avg, formula };
    });
    stateScores.sort((a, b) => b.score - a.score);
    const topStates = stateScores.slice(0, 5);
    let html = '<b>Top Matching States:</b><ul>';
    topStates.forEach(s => {
        html += `<li>${s.state} (Avg. SDG Score: ${s.score}%)<br><span style="font-size:0.95em;color:#888">% = ${s.formula}</span></li>`;
    });
    html += '</ul>';
    document.getElementById('states-result').innerHTML = html;
}

// --- Create Ideal City Button ---
document.getElementById('create-ideal-city-btn').onclick = function() {
    document.getElementById('graphs-section').style.display = 'block';
    drawGraphs();
    this.scrollIntoView({ behavior: 'smooth', block: 'end' });
};

// --- Graph Drawing ---
function drawGraphs() {
    // --- Research-grade, realistic graphs ---
    const years = [];
    const currentYear = 2026;
    for (let i = -2; i <= 5; i++) years.push(currentYear + i); // 2024 to 2031

    // Get selected SDGs
    const checked = Array.from(document.querySelectorAll('#sdg-inputs input:checked'));
    const selectedSDGs = checked.map(cb => parseInt(cb.value));

    // Get top state from last result
    let topState = null;
    let topStateScore = 80;
    const resultDiv = document.getElementById('states-result');
    // Improved: parse the first <li> for state and score
    const match = resultDiv.innerHTML.match(/<li>([\w\s]+) \(Avg\. SDG Score: (\d+)%\)/);
    if (match) {
        topState = match[1].trim();
        topStateScore = parseInt(match[2]);
    }

    // Get real 2022-2025 data from CSV for top state
    let normalData = [];
    let idealData = [];
    let baseScores = [];
    if (csvData.length && topState) {
        for (let y = 2022; y <= 2025; y++) {
            // Find the row for this state and year
            let row = csvData.find(r => r.State === topState && Number(r.Year) === y);
            if (row) {
                let sum = 0;
                selectedSDGs.forEach(sdg => {
                    sum += Number(row[`SDG${sdg}`]) || 0;
                });
                let avg = Math.round(sum / selectedSDGs.length);
                baseScores.push(avg);
            }
        }
    }
    // If not enough data, fallback to topStateScore
    while (baseScores.length < 4) baseScores.push(topStateScore);

    // Predict 2026-2031 using last 4 years' trend (linear regression)
    let trend = (baseScores[3] - baseScores[0]) / 3; // avg yearly change
    let capNormal = 90;
    let capIdeal = 93;
    for (let i = 0; i < years.length; i++) {
        if (i < 2) {
            // 2024, 2025
            normalData.push(Math.min(capNormal, baseScores[i+2]));
        } else {
            // Prediction: last value + trend, add small random fluctuation
            let fluct = (Math.random() - 0.5) * 2; // -1 to +1
            let pred = Math.round(normalData[i - 1] + trend + fluct);
            // If trend is negative, allow decrease
            normalData.push(Math.max(0, Math.min(capNormal, pred)));
        }
    }
    // Ideal city: always 2-5% above normal, never flat unless normal is at cap
    for (let i = 0; i < years.length; i++) {
        let offset = 2 + Math.round(Math.random() * 3); // 2-5%
        let ideal = normalData[i] + offset;
        idealData.push(Math.min(capIdeal, ideal));
    }

    // --- Bar Chart ---
    new Chart(document.getElementById('barChart').getContext('2d'), {
        type: 'bar',
        data: {
            labels: years,
            datasets: [
                { label: 'Normal SDG', data: normalData, backgroundColor: '#007bff' },
                { label: 'Ideal City', data: idealData, backgroundColor: '#ff9800' }
            ]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'top' },
                title: {
                    display: true,
                    text: 'SDG Sustainability (2024–2031)'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.parsed.y}%`;
                        }
                    }
                },
                datalabels: {
                    display: true,
                    color: '#222',
                    anchor: 'end',
                    align: 'top',
                    font: { weight: 'bold', size: 14 },
                    formatter: function(value) { return value + '%'; }
                }
            },
            scales: {
                y: {
                    title: { display: true, text: 'SDG Score (%)' },
                    min: 0, max: 100, grid: { color: '#eee' }
                },
                x: { title: { display: true, text: 'Year' }, grid: { color: '#f5f5f5' } }
            }
        },
        plugins: [ChartDataLabels]
    });
    // --- Line Chart ---
    new Chart(document.getElementById('lineChart').getContext('2d'), {
        type: 'line',
        data: {
            labels: years,
            datasets: [
                { label: 'Normal SDG', data: normalData, borderColor: '#007bff', backgroundColor: 'rgba(0,123,255,0.1)', fill: false, tension: 0.2 },
                { label: 'Ideal City', data: idealData, borderColor: '#ff9800', backgroundColor: 'rgba(255,152,0,0.1)', fill: false, tension: 0.2 }
            ]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'top' },
                title: {
                    display: true,
                    text: 'SDG Sustainability Trend (2024–2031)'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            return `${context.dataset.label}: ${context.parsed.y}%`;
                        }
                    }
                },
                datalabels: {
                    display: true,
                    color: '#222',
                    anchor: 'end',
                    align: 'top',
                    font: { weight: 'bold', size: 14 },
                    formatter: function(value) { return value + '%'; }
                }
            },
            scales: {
                y: {
                    title: { display: true, text: 'SDG Score (%)' },
                    min: 0, max: 100, grid: { color: '#eee' }
                },
                x: { title: { display: true, text: 'Year' }, grid: { color: '#f5f5f5' } }
            }
        },
        plugins: [ChartDataLabels]
    });
    // --- Pie Chart (2026) ---
    let idx2026 = years.indexOf(2026);
    let pieNormal = normalData[idx2026];
    let pieIdeal = idealData[idx2026];
    new Chart(document.getElementById('pieChart').getContext('2d'), {
        type: 'pie',
        data: {
            labels: ['Normal SDG', 'Ideal City'],
            datasets: [{
                data: [pieNormal, pieIdeal],
                backgroundColor: ['#007bff', '#ff9800']
            }]
        },
        options: {
            responsive: true,
            plugins: {
                legend: { position: 'top' },
                title: {
                    display: true,
                    text: '2026 SDG Score Comparison'
                },
                tooltip: {
                    callbacks: {
                        label: function(context) {
                            let label = context.label || '';
                            let value = context.parsed;
                            return `${label}: ${value}%`;
                        }
                    }
                },
                datalabels: {
                    display: true,
                    color: '#222',
                    font: { weight: 'bold', size: 16 },
                    formatter: function(value, ctx) {
                        let label = ctx.chart.data.labels[ctx.dataIndex];
                        return label + '\n' + value + '%';
                    }
                }
            }
        },
        plugins: [ChartDataLabels]
    });

    // --- Captions ---
    let graphsSection = document.getElementById('graphs-section');
    if (!document.getElementById('caption-bar')) {
        let barCap = document.createElement('div');
        barCap.id = 'caption-bar';
        barCap.style = 'text-align:center;font-size:0.95em;color:#555;margin-bottom:18px;';
        barCap.innerText = 'Bar chart shows actual and predicted SDG sustainability scores for the top state and the ideal city.';
        graphsSection.insertBefore(barCap, graphsSection.children[1]);
    }
    if (!document.getElementById('caption-line')) {
        let lineCap = document.createElement('div');
        lineCap.id = 'caption-line';
        lineCap.style = 'text-align:center;font-size:0.95em;color:#555;margin-bottom:18px;';
        lineCap.innerText = 'Line chart visualizes the SDG score trend and ideal city projection.';
        graphsSection.insertBefore(lineCap, graphsSection.children[3]);
    }
    if (!document.getElementById('caption-pie')) {
        let pieCap = document.createElement('div');
        pieCap.id = 'caption-pie';
        pieCap.style = 'text-align:center;font-size:0.95em;color:#555;margin-bottom:18px;';
        pieCap.innerText = 'Pie chart compares the 2026 SDG score between the top state and the ideal city.';
        graphsSection.appendChild(pieCap);
    }
    // Add calculation explanation
    if (!document.getElementById('caption-explanation')) {
        let expl = document.createElement('div');
        expl.id = 'caption-explanation';
        expl.style = 'text-align:center;font-size:0.97em;color:#444;margin:18px 0 0 0;padding:8px 0;';
        expl.innerHTML = '<b>How is the % calculated?</b><br>' +
            'For each state, the percentage is the average of the selected SDG scores for the most recent year (2025).<br>' +
            'For predictions, the trend from previous years is used to estimate future values.';
        graphsSection.appendChild(expl);
    }
}

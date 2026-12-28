# MarketMind AI 📊

### AI-Powered Small Business Intelligence & Demand Planning Platform

MarketMind AI is a full-stack business intelligence platform designed to help small businesses understand sales performance, forecast product demand, monitor inventory health, and make evidence-based business decisions.

## 🚀 Key Features

- **Sales Analytics:** Analyze revenue, units sold, product performance, and sales trends.
- **Demand Forecasting:** Forecast future product demand using Machine Learning.
- **Model Evaluation:** Compare Random Forest against a moving-average baseline using MAE and RMSE.
- **Inventory Intelligence:** Identify stock conditions, reorder needs, and inventory risks.
- **Business Recommendations:** Generate prioritized recommendations based on available business data.
- **CSV Data Upload:** Upload, validate, preview, and analyze sales datasets.
- **Business Reports:** Generate PDF reports and downloadable CSV exports.
- **Persistent Storage:** Store uploaded dataset metadata using SQLite.
- **Responsive Dashboard:** Access business insights through a responsive workspace.

## 🛠️ Tech Stack

**Frontend**
- React 19
- Vite 8
- JavaScript
- CSS

**Backend**
- Python
- FastAPI
- SQLite

**Machine Learning & Data Analysis**
- Scikit-learn
- Pandas
- NumPy
- Matplotlib

**Testing**
- Vitest
- React Testing Library
- Playwright
- Python unittest

## 🧠 Machine Learning Approach

MarketMind AI uses a Random Forest forecasting model and compares its performance with a simple moving-average baseline.

The platform:
- Uses chronological train/test splitting.
- Evaluates models using MAE and RMSE.
- Selects the better-performing model.
- Handles insufficient historical data transparently.
- Avoids presenting synthetic demo predictions as actual business forecasts.

## 🧪 Testing Results

The project completed its comprehensive Phase 10 testing.

| Test Suite | Passed |
|---|---:|
| Backend unit tests | 16 |
| Frontend tests | 16 |
| Playwright E2E tests | 10 |
| **Total** | **42** |

Additional verification:
- ESLint passed.
- Production build passed.
- Uploaded data and important project files passed integrity checks.

## 💻 Run Locally

### Frontend

```bash
npm install
npm run dev
```

### Backend

Activate the Python virtual environment and run:

```powershell
cd ml
.\venv\Scripts\python.exe -m uvicorn api:app --reload
```

Frontend: `http://localhost:5173`

Backend: `http://127.0.0.1:8000`

### Run Tests

```bash
npm run test
npm run test:e2e
npm run lint
npm run build
```

Backend tests:

```powershell
.\ml\venv\Scripts\python.exe -m unittest discover -s ml/tests -v
```

## 📸 Application Screenshots

### Overview Dashboard
<img width="1907" height="897" alt="overview png" src="https://github.com/user-attachments/assets/82d20470-6cf4-446e-a5b7-0af5d2379994" />

### Sales Analytics
<img width="1913" height="915" alt="analytics png" src="https://github.com/user-attachments/assets/2876217f-71d5-4ce5-a2a5-6638dc998ca0" />

### Demand Forecasting
<img width="1915" height="740" alt="forecasting png (2)" src="https://github.com/user-attachments/assets/ec42fa85-1957-46f5-800f-534e8d491cbe" />

### Inventory Intelligence
<img width="1902" height="757" alt="inventory png" src="https://github.com/user-attachments/assets/dab11e77-c2df-4b08-9683-d6fa4c202094" />

### Business Recommendations
<img width="1907" height="910" alt="recommendations png" src="https://github.com/user-attachments/assets/37a65138-a3fe-4fee-bc17-0317c07388e4" />

### Business Reports
<img width="1902" height="890" alt="image" src="https://github.com/user-attachments/assets/db526e2c-b553-4901-8eb4-074b48295bab" />

### Workspace Settings
<img width="1901" height="735" alt="settings png" src="https://github.com/user-attachments/assets/75e13c11-5e5d-4738-b222-d8f68462a1be" />

## 🔐 Security & Limitations

MarketMind AI is currently a local MVP and portfolio project.

It includes CSV validation, safe upload path handling, parameterized SQLite queries, upload size limits, and CSV formula-injection protection.

It has not yet implemented authentication or multi-user tenant isolation. Additional security and infrastructure work is required before public production deployment.

## 👩‍💻 Developer

**Pooja U**

B.Tech – Artificial Intelligence and Data Science

GitHub: [Poojaaa24](https://github.com/Poojaaa24)

---

*Built as a hands-on project exploring full-stack development, machine learning, data analytics, and practical business intelligence.*

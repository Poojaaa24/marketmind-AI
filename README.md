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

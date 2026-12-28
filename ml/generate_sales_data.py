
import pandas as pd
import numpy as np

# Generate repeatable sample data
np.random.seed(42)

# Create 180 days of dates
dates = pd.date_range(
    start="2026-01-01",
    periods=180,
    freq="D"
)

# Sample products and their daily demand
products = {
    "Laptop": {"price": 45000, "demand": 4},
    "Mouse": {"price": 500, "demand": 15},
    "Keyboard": {"price": 1200, "demand": 10},
    "Headphones": {"price": 2500, "demand": 8},
    "Monitor": {"price": 12000, "demand": 5}
}

records = []

for date in dates:
    for product, details in products.items():

        # Slightly vary demand by day of the week
        weekday_effect = 1.2 if date.weekday() in [5, 6] else 1.0

        # Add a small gradual trend
        trend = (date - dates[0]).days * 0.01

        # Generate daily units sold
        units = int(max(
            0,
            np.random.normal(
                details["demand"] * weekday_effect + trend,
                2
            )
        ))

        records.append({
            "Date": date,
            "Product": product,
            "Units_Sold": units,
            "Unit_Price": details["price"]
        })

# Convert records into a DataFrame
df = pd.DataFrame(records)

# Calculate revenue
df["Revenue"] = df["Units_Sold"] * df["Unit_Price"]

# Save dataset
df.to_csv("data/sales_history.csv", index=False)

print("Sales dataset generated successfully!")
print("Total records:", len(df))
print("\nFirst five records:")
print(df.head())

print("\nDataset date range:")
print(df["Date"].min(), "to", df["Date"].max())

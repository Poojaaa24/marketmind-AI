import pandas as pd
import matplotlib.pyplot as plt
import seaborn as sns

# Load sales data
df = pd.read_csv("data/sales.csv")

# Calculate revenue
df["Revenue"] = df["Units_Sold"] * df["Unit_Price"]

# Chart 1: Revenue by product
plt.figure(figsize=(10, 5))

sns.barplot(
    data=df,
    x="Product",
    y="Revenue",
    estimator=sum,
    errorbar=None
)

plt.title("Revenue by Product")
plt.xlabel("Product")
plt.ylabel("Revenue (Rs.)")
plt.xticks(rotation=20)
plt.tight_layout()

plt.savefig("revenue_by_product.png")
plt.show()

# Chart 2: Units sold by product
plt.figure(figsize=(10, 5))

sns.barplot(
    data=df,
    x="Product",
    y="Units_Sold",
    estimator=sum,
    errorbar=None
)

plt.title("Total Units Sold by Product")
plt.xlabel("Product")
plt.ylabel("Units Sold")
plt.tight_layout()

plt.savefig("units_sold_by_product.png")
plt.show()

print("Both charts created successfully!")
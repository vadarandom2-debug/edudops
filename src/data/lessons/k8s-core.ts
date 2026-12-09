import type { Article } from "@/data/curriculum";

// Kubernetes module: architecture, objects, setup, namespaces, workloads, Services and config.

export const K8S_ARCHITECTURE: Article = {
  id: "k8s-architecture",
  slug: "k8s-architecture",
  title: "Kubernetes Architecture: Who Does What",
  description: "The brain and the muscles of a cluster, what happens after kubectl apply, every object in one table, your own cluster with minikube, and namespaces.",
  week: 7,
  readTime: 14,
  xp: 125,
  tags: ["kubernetes", "architecture", "minikube", "plain-english"],
  content: `# Kubernetes Architecture: Who Does What

Docker solved "it works on my machine". But Rocket Pizza now runs 40 containers. Who restarts the one that crashes at 3 a.m.? Who sends traffic only to healthy copies? Who adds more copies on Friday night? That job is called **orchestration**, and Kubernetes does it.

## Why Orchestration?

| Without Kubernetes | With Kubernetes |
|--------------------|-----------------|
| A container crashes and stays down until someone notices | It's restarted within seconds (self-healing) |
| Friday traffic triples and the app slows to a crawl | The autoscaler adds copies automatically |
| New versions need a maintenance window | Rolling updates with no downtime, and a one-line undo |
| Someone spreads traffic by hand | A Service spreads it across healthy copies |
| A server dies and its apps die with it | Its pods are moved to healthy servers |
| Settings are baked into images | ConfigMaps and Secrets keep settings separate |

Kubernetes came out of Google in 2014, based on its in-house system called Borg. Today the CNCF looks after it, and every big cloud offers it.

## The Brain and the Muscles

A cluster has two kinds of machines. The **control plane** is the brain: it decides. The **worker nodes** are the muscles: they run your apps.

[[diagram:k8s-cluster]]

| Control plane part | What it means | In a restaurant chain |
|--------------------|---------------|-----------------------|
| API server | The front door. Everything, including kubectl, talks to it | Head office reception |
| etcd | A small database holding the whole state of the cluster | The filing cabinet with every plan |
| Scheduler | Chooses which node each new pod runs on | The manager assigning cooks to kitchens |
| Controller manager | Keeps checking that reality matches the plan, and fixes it | The area manager doing rounds |

| Worker node part | What it means |
|------------------|---------------|
| kubelet | The node's agent. Takes orders from the API server and reports back |
| kube-proxy | Sets up the network rules so traffic reaches the right pod |
| Container runtime | The thing that actually runs containers (usually containerd) |
| Pods | Your running apps |

\`\`\`bash
kubectl get nodes -o wide            # every machine, its IP and runtime
kubectl get pods -n kube-system      # the cluster's own parts, running as pods
\`\`\`

## What Happens When You Run kubectl apply

[[diagram:k8s-apply-flow]]

1. You send your YAML to the **API server**, which checks it and saves it in **etcd**.
2. The **scheduler** notices a pod with no home and picks a node with enough free CPU and memory.
3. That node's **kubelet** sees the assignment, pulls the image and starts the containers.
4. The **controllers** keep watching. If the pod dies, they make a new one.

## Every Object in One Table

| Object | What it means | Remember |
|--------|---------------|----------|
| Pod | One running copy of your app (one or more containers sharing an IP) | Pods are temporary. Don't create them by hand |
| Deployment | Runs and updates a set of identical pods | Use it for stateless apps like the menu service |
| StatefulSet | Like a Deployment, but each pod keeps its name and disk | Databases |
| DaemonSet | Runs one pod on every node | Log collectors, monitoring agents |
| Service | A stable name and IP in front of changing pods | Pods come and go; the Service stays |
| Ingress | Web traffic rules: which URL goes to which Service | One public entrance for many apps |
| ConfigMap | Normal settings | Log level, feature flags |
| Secret | Sensitive settings | Passwords, API keys |
| Namespace | A separate area inside the cluster | dev, staging, production |
| PersistentVolume (PV / PVC) | Storage that outlives pods; a PVC is a request for some | Database disks |
| HPA | Adds and removes pods based on load | Friday night |
| RBAC | Who is allowed to do what | Leo can deploy to dev, not to production |

## Build Your Own Cluster with minikube

**minikube** runs a small, real Kubernetes cluster on your laptop. You need Docker installed first.

\`\`\`bash
# macOS
brew install kubectl minikube

# Linux
curl -LO "https://dl.k8s.io/release/$(curl -Ls https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
sudo install kubectl /usr/local/bin/
curl -LO https://storage.googleapis.com/minikube/releases/latest/minikube-linux-amd64
sudo install minikube-linux-amd64 /usr/local/bin/minikube

minikube start --driver=docker       # create the cluster
minikube status
kubectl get nodes                    # one node, Ready
minikube dashboard                   # a web view of the cluster
minikube addons enable metrics-server   # needed later for autoscaling
minikube stop                        # pause it to save battery
minikube delete                      # throw it away
\`\`\`

kubectl keeps a list of clusters it knows in \`~/.kube/config\`. Each entry is a **context**:

\`\`\`bash
kubectl config get-contexts             # all clusters you can talk to (* = current)
kubectl config use-context minikube     # switch cluster
kubectl config set-context --current --namespace=dev   # change the default namespace
\`\`\`

## Namespaces: Rooms in One Building

A namespace is a separate area of the cluster. Rocket Pizza runs dev, staging and production in one cluster, each in its own namespace, each with a limit on how much it can use.

[[diagram:k8s-namespaces]]

\`\`\`bash
kubectl get namespaces                  # default, kube-system, kube-public ...
kubectl create namespace dev
kubectl apply -f menu.yaml -n dev       # deploy into dev
kubectl get all -n dev                  # everything in dev
kubectl get pods -A                     # pods in all namespaces
kubectl delete namespace dev            # deletes the namespace AND everything inside
\`\`\`

Pods, Deployments, Services and ConfigMaps live **inside** a namespace. Nodes, PersistentVolumes and namespaces themselves belong to the **whole cluster**.

## When It Breaks: The Wrong Cluster

Leo wants to clean up his test pods and runs \`kubectl delete deployment menu\`. A second later the production menu disappears. His terminal was still pointing at the production cluster from yesterday.

Kubernetes heals a lot, but it can't heal a deleted Deployment: Maya re-applies the YAML from Git and the menu is back in a minute. Then the team changes three habits:

- Always check where you are: \`kubectl config current-context\`.
- Show the current cluster and namespace in the terminal prompt.
- Give developers read-only access to production with **RBAC**. Changes go through the pipeline.

## Try It Yourself

1. Start minikube and run \`kubectl get nodes\` and \`kubectl get pods -n kube-system\`. Find etcd, the API server and the scheduler.
2. \`kubectl create deployment hello --image=nginx:alpine\`, then \`kubectl get pods -o wide\`: which node did the scheduler pick?
3. Create \`dev\` and \`prod\` namespaces, deploy nginx into each, and compare \`kubectl get all -n dev\` with \`-n prod\`.
4. Delete the \`dev\` namespace and watch everything inside it disappear.

## Key Takeaways

- The **control plane** decides (API server, etcd, scheduler, controllers); **nodes** do the work (kubelet, kube-proxy, runtime).
- Everything goes through the **API server**. You describe what you want; Kubernetes makes it happen.
- **minikube** gives you a real cluster on your laptop for practice.
- **Namespaces** split one cluster into separate areas. Always check your context before you delete.`,
};

export const K8S_WORKLOADS: Article = {
  id: "k8s-pods-services-config",
  slug: "k8s-pods-services-config",
  title: "Pods, Deployments, Services & Config",
  description: "The four objects you'll write every week: pods, Deployments, Services and ConfigMaps/Secrets, with real YAML explained line by line.",
  week: 7,
  readTime: 15,
  xp: 125,
  tags: ["kubernetes", "deployments", "services", "configmaps", "plain-english"],
  content: `# Pods, Deployments, Services & Config

Most days, a DevOps engineer writes the same four kinds of Kubernetes object. Learn these well and you can run almost any web app. We'll set up Rocket Pizza's menu service from scratch.

## Pods: The Smallest Piece

A **pod** wraps one or more containers that share an IP address and storage. Usually it's one container. Pods are **temporary**: they can be deleted, moved or replaced at any moment, and a replacement gets a new name and a new IP.

\`\`\`yaml
apiVersion: v1
kind: Pod
metadata:
  name: menu-test
  labels:
    app: menu
spec:
  containers:
    - name: menu
      image: rocketpizzaacr.azurecr.io/menu:1.4.2
      ports:
        - containerPort: 3000
\`\`\`

\`\`\`bash
kubectl apply -f pod.yaml
kubectl get pods
kubectl describe pod menu-test       # details and recent events (read the bottom!)
kubectl logs -f menu-test            # follow the logs
kubectl exec -it menu-test -- sh     # a shell inside
kubectl delete pod menu-test
\`\`\`

| Pod phase | What it means |
|-----------|---------------|
| Pending | Accepted, waiting for a node or still pulling the image |
| Running | At least one container is running |
| Succeeded | All containers finished their job without errors |
| Failed | A container stopped with an error |
| Unknown | Kubernetes can't reach the node to ask |

> Never run a bare pod in production. If it dies, nothing brings it back. Use a Deployment.

## Deployments: The Staffing Plan

A **Deployment** says "keep three copies of this pod running, and here's how to update them". It creates a **ReplicaSet**, and the ReplicaSet keeps the right number of pods alive.

[[diagram:k8s-deploy-hierarchy]]

\`\`\`yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: menu
  labels:
    app: menu
spec:
  replicas: 3
  selector:
    matchLabels:
      app: menu
  strategy:
    type: RollingUpdate
    rollingUpdate:
      maxSurge: 1
      maxUnavailable: 0
  template:
    metadata:
      labels:
        app: menu
    spec:
      containers:
        - name: menu
          image: rocketpizzaacr.azurecr.io/menu:1.4.2
          ports:
            - containerPort: 3000
\`\`\`

| Line | What it means |
|------|---------------|
| \`apiVersion: apps/v1\` | Which version of the Kubernetes API understands this object |
| \`replicas: 3\` | Keep three copies running at all times |
| \`selector.matchLabels\` | "My pods are the ones labelled app: menu" |
| \`template.metadata.labels\` | The label stamped on every new pod. It must match the selector |
| \`strategy: RollingUpdate\` | Replace pods a few at a time during updates |
| \`maxSurge: 1\` | Allow one extra pod during an update |
| \`maxUnavailable: 0\` | Never drop below three ready pods |

\`\`\`bash
kubectl apply -f deployment.yaml
kubectl get deployment menu          # READY 3/3
kubectl get replicaset               # the ReplicaSet it created
kubectl delete pod <one-menu-pod>    # watch a new one appear...
kubectl get pods -w                  # ...live (Ctrl+C to stop)
\`\`\`

## Services: One Phone Number for Many Cooks

Pods get new IPs every time they're replaced, so nobody should call a pod directly. A **Service** is a stable name and IP that always forwards to the healthy pods with the right label.

[[diagram:k8s-service-types]]

| Type | Who can reach it | Use it for |
|------|------------------|------------|
| ClusterIP (default) | Only things inside the cluster | Services talking to each other: orders calls menu |
| NodePort | Anyone who can reach a node, on a port from 30000 to 32767 | Quick tests, minikube |
| LoadBalancer | The internet, through a cloud load balancer with a public IP | Public apps on AKS |
| ExternalName | A nickname for something outside the cluster | An external database or API |

\`\`\`yaml
apiVersion: v1
kind: Service
metadata:
  name: menu
spec:
  type: LoadBalancer
  selector:
    app: menu
  ports:
    - port: 80
      targetPort: 3000
\`\`\`

| Line | What it means |
|------|---------------|
| \`selector: app: menu\` | Send traffic to pods with this label |
| \`port: 80\` | The port callers use |
| \`targetPort: 3000\` | The port the app listens on inside the pod |
| \`type: LoadBalancer\` | On AKS, Azure creates a load balancer with a public IP |

Inside the cluster, any pod can now call \`http://menu\` (or \`http://menu.production.svc.cluster.local\` from another namespace). For many web apps behind one public IP, with rules like \`/menu\` and \`/orders\`, you add an **Ingress** in front of ClusterIP Services.

\`\`\`bash
kubectl get service menu                     # look for EXTERNAL-IP
kubectl expose deployment menu --type=NodePort --port=80 --target-port=3000   # quick way, no YAML
minikube service menu --url                  # the URL on minikube
kubectl port-forward deployment/menu 8080:3000   # test from your laptop, no Service needed
\`\`\`

## ConfigMaps & Secrets: Settings From the Outside

The same image should run in dev, staging and production. What changes between them, like log level or database password, goes in from the outside.

[[diagram:k8s-config-inject]]

\`\`\`yaml
apiVersion: v1
kind: ConfigMap
metadata:
  name: menu-config
data:
  APP_ENV: production
  LOG_LEVEL: info
---
apiVersion: v1
kind: Secret
metadata:
  name: menu-secrets
type: Opaque
stringData:
  DB_PASSWORD: change-me
\`\`\`

Better: create the secret from the command line so it never sits in a file in Git:

\`\`\`bash
kubectl create secret generic menu-secrets --from-literal=DB_PASSWORD='s3cret!'
\`\`\`

Then plug them into the Deployment's container:

\`\`\`yaml
          envFrom:
            - configMapRef:
                name: menu-config          # every key becomes an env variable
          env:
            - name: DB_PASSWORD
              valueFrom:
                secretKeyRef:
                  name: menu-secrets       # one key from the Secret
                  key: DB_PASSWORD
          volumeMounts:
            - name: config
              mountPath: /etc/menu         # or mount keys as files
      volumes:
        - name: config
          configMap:
            name: menu-config
\`\`\`

> Base64 is not encryption. Anyone who can read the Secret can decode it in one command.

\`\`\`bash
kubectl get secret menu-secrets -o jsonpath='{.data.DB_PASSWORD}' | base64 -d
\`\`\`

Protect Secrets with RBAC, and in production keep the real values in **Azure Key Vault** and sync them in.

## When It Breaks: The Service That Goes Nowhere

Leo deploys a new \`orders\` Service. Every request times out. Maya checks where the Service is sending traffic:

\`\`\`bash
kubectl get endpoints orders
# NAME     ENDPOINTS   AGE
# orders   <none>      5m
\`\`\`

No endpoints means the Service's selector matches **no pods**. The Service says \`app: orders\`; the pods are labelled \`app: order\`. One missing letter. Leo fixes the label and the endpoints fill in at once.

**Rule of thumb:** if a Service doesn't work, check \`kubectl get endpoints\` first.

## Try It Yourself

1. Apply the Deployment and a NodePort Service on minikube. Open the app with \`minikube service menu --url\` (use \`nginx:alpine\` and \`targetPort: 80\` if you have no app).
2. Delete a pod and watch the ReplicaSet replace it.
3. Create the ConfigMap, add \`envFrom\` to the Deployment, re-apply, then check with \`kubectl exec deploy/menu -- env\`.
4. Break the Service selector on purpose and look at \`kubectl get endpoints\`.

## Key Takeaways

- **Pods** are temporary copies of your app; never run them bare.
- **Deployments** keep the right number of pods running and update them safely.
- **Services** give changing pods one stable address; the type decides who can reach it.
- **ConfigMaps** and **Secrets** keep settings out of the image. Base64 is not encryption.`,
};
